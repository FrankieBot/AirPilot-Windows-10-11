#!/usr/bin/env python3
"""Writes a health report for one GitHub repository: open pull requests,
workflow results and durations, alerts, branches and (optionally) how far the
repository is behind an upstream project.

It only reads. Everything comes from the GitHub REST API through `gh api`, with
whatever token `gh` already has, so it shows exactly what that token may see.
No AI and no third-party code: the status (GREEN, AMBER or RED) follows the
fixed rules in docs/repository-automation/MAINTENANCE-SCHEDULE.md.

A number this script could not read is reported as ACCESS REQUIRED, never as
zero.

Usage:
  python3 .github/scripts/repo_health.py --repo OWNER/NAME
      [--config .github/repo-maintenance.json] [--days 30]
      [--markdown report.md] [--json report.json] [--fail-on red|amber]

Exit status: 0 report written; 1 status reached --fail-on; 2 could not run.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import statistics
import subprocess
import sys
import urllib.parse
from pathlib import Path

FRAMEWORK_VERSION = "1.0.0"
CONFIG_NAME = ".github/repo-maintenance.json"
DEFAULTS = {
    "window_days": 30,
    "stale_pr_days": 14,
    "stale_branch_days": 60,
    "min_success_rate": 0.9,
    "min_runs_for_rate": 5,
    "expect_disabled_workflows": [],
    "upstream": None,
}
LEVELS = {"GREEN": 0, "AMBER": 1, "RED": 2}
ACCESS = "ACCESS REQUIRED"
MAX_PAGES = 10
MAX_BRANCH_LOOKUPS = 40
_REPO = re.compile(r"^[A-Za-z0-9_.\-]+/[A-Za-z0-9_.\-]+$")


class GhApi:
    """Read-only calls to the GitHub REST API through the `gh` command."""

    def get(self, path: str, params: dict | None = None):
        """(status, data). status is 200 or the HTTP error code; 0 = no answer."""
        url = path + ("?" + urllib.parse.urlencode(params) if params else "")
        try:
            done = subprocess.run(
                ["gh", "api", "-H", "Accept: application/vnd.github+json", url],
                stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=60,
            )
        except (OSError, subprocess.TimeoutExpired):
            return 0, None
        if done.returncode != 0:
            match = re.search(r"HTTP (\d{3})", done.stderr or "")
            return (int(match.group(1)) if match else 0), None
        try:
            return 200, json.loads(done.stdout)
        except json.JSONDecodeError:
            return 0, None


def paged(api, path: str, params: dict | None = None, key: str | None = None):
    """(status, items, complete) over `per_page=100&page=N`."""
    items: list = []
    for page in range(1, MAX_PAGES + 1):
        status, data = api.get(path, {**(params or {}), "per_page": 100, "page": page})
        if status != 200:
            return status, items, False
        batch = data.get(key, []) if key else data
        if not isinstance(batch, list):
            return 0, items, False
        items.extend(batch)
        if len(batch) < 100:
            return 200, items, True
    return 200, items, False


def parse_time(text: str | None) -> dt.datetime | None:
    if not text:
        return None
    try:
        return dt.datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        return None


def age_days(text: str | None, now: dt.datetime) -> int | None:
    when = parse_time(text)
    return None if when is None else max(0, (now - when).days)


def load_config(path: Path) -> dict:
    config = dict(DEFAULTS)
    if path.is_file():
        data = json.loads(path.read_text("utf-8")).get("repo_health", {})
        unknown = set(data) - set(DEFAULTS)
        if unknown:
            raise ValueError(f"unknown repo_health setting(s): {', '.join(sorted(unknown))}")
        config.update(data)
    return config


def ls_remote_tags(git_url: str) -> list[str] | None:
    """Tag names of a remote repository; None when it cannot be reached."""
    if not re.match(r"^https://[A-Za-z0-9.\-]+/[A-Za-z0-9_.\-/]+$", git_url):
        return None
    try:
        done = subprocess.run(
            ["git", "ls-remote", "--tags", "--refs", git_url],
            stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=60,
            env={**os.environ, "GIT_TERMINAL_PROMPT": "0"},
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    if done.returncode != 0:
        return None
    return [line.split("refs/tags/", 1)[1] for line in done.stdout.splitlines() if "refs/tags/" in line]


def version_tuple(text: str) -> tuple[int, ...] | None:
    match = re.fullmatch(r"v?(\d+)\.(\d+)\.(\d+)", text.strip())
    return tuple(int(part) for part in match.groups()) if match else None


def read_local_version(root: Path, spec: dict) -> str | None:
    try:
        text = (root / spec["file"]).read_text("utf-8")
        if spec.get("json_key"):
            return str(json.loads(text)[spec["json_key"]])
        return text.strip().splitlines()[0]
    except (OSError, KeyError, IndexError, ValueError):
        return None


def collect(api, repo: str, config: dict, now: dt.datetime, root: Path, tags=ls_remote_tags) -> dict:
    """Everything the report shows, as plain data."""
    report: dict = {"repo": repo, "generated_at": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "framework_version": FRAMEWORK_VERSION,
                    "window_days": config["window_days"], "unreadable": [], "findings": []}
    unreadable = report["unreadable"]
    findings = report["findings"]

    def finding(level: str, code: str, message: str) -> None:
        findings.append({"level": level, "code": code, "message": message})

    def missed(what: str, status: int) -> None:
        unreadable.append({"what": what, "http_status": status})

    status, meta = api.get(f"repos/{repo}")
    if status != 200 or not isinstance(meta, dict):
        raise RuntimeError(f"cannot read the repository itself (HTTP {status})")
    branch = meta.get("default_branch") or "main"
    report["repository"] = {"private": bool(meta.get("private")), "default_branch": branch, "archived": bool(meta.get("archived"))}

    security = meta.get("security_and_analysis")
    if isinstance(security, dict):
        report["security_settings"] = {name: (value or {}).get("status") for name, value in sorted(security.items())}
        if not meta.get("private") and report["security_settings"].get("secret_scanning_push_protection") == "disabled":
            finding("AMBER", "A6", "Secret scanning push protection is off.")
    else:
        report["security_settings"] = None
        unreadable.append({"what": "security settings (secret scanning, push protection)", "http_status": "field not returned to this token"})

    status, rules = api.get(f"repos/{repo}/rules/branches/{urllib.parse.quote(branch, safe='')}")
    if status == 200 and isinstance(rules, list):
        kinds = sorted({str(rule.get("type")) for rule in rules})
        required = sorted(str(check.get("context")) for rule in rules if rule.get("type") == "required_status_checks"
                          for check in (rule.get("parameters") or {}).get("required_status_checks", []))
        report["branch_rules"] = {"types": kinds, "required_checks": required}
        if not kinds:
            finding("AMBER", "A5", f"No rules protect the branch \"{branch}\": it can be force-pushed or deleted.")
        elif "required_status_checks" in kinds and not required:
            finding("AMBER", "A7", f"The rules on \"{branch}\" ask for status checks but list none, so nothing has to pass before a merge.")
    else:
        report["branch_rules"] = None
        missed(f"rules on the branch {branch}", status)

    status, pulls, complete = paged(api, f"repos/{repo}/pulls", {"state": "open"})
    if status == 200:
        rows = [{"number": pr.get("number"), "draft": bool(pr.get("draft")), "age_days": age_days(pr.get("created_at"), now),
                 "idle_days": age_days(pr.get("updated_at"), now), "author": str((pr.get("user") or {}).get("login", ""))} for pr in pulls]
        report["pull_requests"] = {"open": len(rows), "drafts": sum(row["draft"] for row in rows), "complete": complete,
                                   "oldest_days": max((row["age_days"] or 0 for row in rows), default=0), "rows": rows}
        stale = [row for row in rows if (row["age_days"] or 0) > config["stale_pr_days"]]
        if stale:
            finding("AMBER", "A1", f"{len(stale)} open pull request(s) older than {config['stale_pr_days']} days: " + ", ".join(f"#{row['number']}" for row in stale[:10]))
    else:
        report["pull_requests"] = None
        missed("pull requests", status)

    status, issues, complete = paged(api, f"repos/{repo}/issues", {"state": "open"})
    if status == 200:
        real = [issue for issue in issues if "pull_request" not in issue]
        report["issues"] = {"open": len(real), "complete": complete, "oldest_days": max((age_days(i.get("created_at"), now) or 0 for i in real), default=0)}
    else:
        report["issues"] = None
        missed("issues", status)

    report["workflows"] = _workflows(api, repo, branch, config, now, finding, missed)
    report["alerts"] = _alerts(api, repo, finding, missed)
    report["branches"] = _branches(api, repo, branch, config, now, missed)
    report["upstream"] = _upstream(config, root, tags, finding)

    worst = max((LEVELS[item["level"]] for item in findings), default=0)
    report["status"] = [name for name, value in LEVELS.items() if value == worst][0]
    return report


def _workflows(api, repo, branch, config, now, finding, missed):
    since = (now - dt.timedelta(days=config["window_days"])).strftime("%Y-%m-%d")
    status, runs, complete = paged(api, f"repos/{repo}/actions/runs", {"created": f">={since}"}, key="workflow_runs")
    if status != 200:
        missed("workflow runs", status)
        return None
    # Runs are grouped by workflow, not by run title: GitHub's own scanners give
    # every run a different title ("PR #2", "Scheduled").
    states = None
    titles: dict = {}
    status, listed, _complete = paged(api, f"repos/{repo}/actions/workflows", key="workflows")
    if status == 200:
        states = {str(item.get("name")): str(item.get("state")) for item in listed}
        titles = {item["id"]: str(item.get("name")) for item in listed if item.get("id") is not None}
    else:
        missed("workflow list", status)
    by_name: dict[str, dict] = {}
    latest_on_default: dict[str, dict] = {}
    for run in runs:
        name = titles.get(run.get("workflow_id")) or str(run.get("name") or run.get("path") or "?")
        row = by_name.setdefault(name, {"runs": 0, "success": 0, "failure": 0, "cancelled": 0, "other": 0, "seconds": []})
        row["runs"] += 1
        conclusion = run.get("conclusion")
        if conclusion == "success":
            row["success"] += 1
        elif conclusion in ("failure", "timed_out", "startup_failure"):
            row["failure"] += 1
        elif conclusion == "cancelled":
            row["cancelled"] += 1
        else:
            row["other"] += 1
        start, end = parse_time(run.get("run_started_at")), parse_time(run.get("updated_at"))
        if run.get("status") == "completed" and start and end and end >= start:
            row["seconds"].append((end - start).total_seconds())
        if run.get("head_branch") == branch and run.get("event") != "pull_request" and run.get("status") == "completed":
            seen = latest_on_default.get(name)
            if seen is None or str(run.get("created_at")) > str(seen.get("created_at")):
                latest_on_default[name] = run
    rows = []
    for name in sorted(by_name):
        row = by_name[name]
        counted = row["success"] + row["failure"]
        rate = row["success"] / counted if counted else None
        seconds = row.pop("seconds")
        row.update({"name": name, "success_rate": None if rate is None else round(rate, 3),
                    "median_seconds": round(statistics.median(seconds)) if seconds else None,
                    "wall_clock_minutes": round(sum(seconds) / 60, 1)})
        rows.append(row)
        if rate is not None and counted >= config["min_runs_for_rate"] and rate < config["min_success_rate"]:
            finding("AMBER", "A2", f"Workflow \"{name}\" passed {row['success']} of {counted} finished runs in {config['window_days']} days ({rate:.0%}).")
    for name in sorted(latest_on_default):
        run = latest_on_default[name]
        if run.get("conclusion") in ("failure", "timed_out", "startup_failure"):
            finding("RED", "R1", f"The latest run of \"{name}\" on \"{branch}\" failed (run {run.get('id')}).")

    if states is not None:
        for name, state in sorted(states.items()):
            if state == "disabled_inactivity":
                finding("AMBER", "A4", f"GitHub switched off workflow \"{name}\" because the repository was inactive.")
        for name in config["expect_disabled_workflows"]:
            if states.get(name) == "active":
                finding("RED", "R3", f"Workflow \"{name}\" is active but this repository expects it to stay disabled.")
    return {"since": since, "complete": complete, "total_runs": len(runs), "rows": rows, "states": states,
            "wall_clock_minutes": round(sum(row["wall_clock_minutes"] for row in rows), 1)}


def _alerts(api, repo, finding, missed):
    result: dict = {}
    for kind, path, severity in (
        ("code_scanning", f"repos/{repo}/code-scanning/alerts", lambda a: (a.get("rule") or {}).get("security_severity_level") or (a.get("rule") or {}).get("severity")),
        ("dependabot", f"repos/{repo}/dependabot/alerts", lambda a: (a.get("security_advisory") or {}).get("severity")),
        ("secret_scanning", f"repos/{repo}/secret-scanning/alerts", lambda a: "secret"),
    ):
        status, alerts, complete = paged(api, path, {"state": "open"})
        if status != 200:
            result[kind] = None
            missed(f"{kind.replace('_', ' ')} alerts", status)
            continue
        counts: dict[str, int] = {}
        tools: dict[str, int] = {}
        refs: dict[str, int] = {}
        for alert in alerts:
            level = str(severity(alert) or "unknown").lower()
            counts[level] = counts.get(level, 0) + 1
            if kind == "code_scanning":
                tool = str((alert.get("tool") or {}).get("name") or "unknown")
                ref = str((alert.get("most_recent_instance") or {}).get("ref") or "unknown")
                tools[tool] = tools.get(tool, 0) + 1
                refs[ref] = refs.get(ref, 0) + 1
        result[kind] = {"open": len(alerts), "by_severity": dict(sorted(counts.items())), "complete": complete}
        if kind == "code_scanning":
            # Counts only. The rule, the file and the line of an alert stay in
            # the Security tab: this report can be read by anyone who can read
            # the repository's workflow runs.
            result[kind].update({"by_tool": dict(sorted(tools.items())), "by_ref": dict(sorted(refs.items()))})
        serious = counts.get("critical", 0) + counts.get("high", 0) + counts.get("secret", 0)
        if serious:
            finding("RED", "R2", f"{serious} open {kind.replace('_', ' ')} alert(s) of high or critical severity.")
    return result


def _branches(api, repo, default, config, now, missed):
    status, branches, complete = paged(api, f"repos/{repo}/branches")
    if status != 200:
        missed("branches", status)
        return None
    others = [b for b in branches if b.get("name") != default]
    stale, checked = [], 0
    for item in others[:MAX_BRANCH_LOOKUPS]:
        sha = (item.get("commit") or {}).get("sha")
        if not sha or not re.fullmatch(r"[0-9a-f]{40}", str(sha)):
            continue
        status, commit = api.get(f"repos/{repo}/commits/{sha}")
        if status != 200:
            continue
        checked += 1
        days = age_days(((commit.get("commit") or {}).get("committer") or {}).get("date"), now)
        if days is not None and days > config["stale_branch_days"]:
            stale.append({"name": str(item.get("name")), "idle_days": days})
    return {"total": len(branches), "complete": complete, "checked_for_age": checked, "not_checked": len(others) - checked,
            "stale": sorted(stale, key=lambda row: -row["idle_days"])}


def _upstream(config, root, tags, finding):
    spec = config.get("upstream")
    if not spec:
        return None
    local = read_local_version(root, spec.get("local_version", {}))
    names = tags(spec.get("git_url", ""))
    if names is None or local is None or version_tuple(local) is None:
        return {"status": "UNKNOWN", "local_version": local, "reason": "could not read the upstream tags or the local version"}
    versions = sorted({v for v in (version_tuple(name) for name in names) if v})
    newer = [v for v in versions if v > version_tuple(local)]
    latest = ".".join(str(part) for part in versions[-1]) if versions else None
    if newer:
        finding("AMBER", "A3", f"Upstream has {len(newer)} release(s) newer than {local} (latest {latest}).")
    return {"status": "BEHIND" if newer else "UP TO DATE", "local_version": local, "latest_upstream": latest, "releases_behind": len(newer)}


def cell(value, limit: int = 80) -> str:
    """Text from the API is untrusted: keep it inside one table cell, and keep
    it from becoming a link, a mention or HTML."""
    text = "n/a" if value is None else str(value)
    text = re.sub(r"[\r\n\t]+", " ", text)[:limit]
    return re.sub(r"([\\|`*_<>\[\]@])", r"\\\1", text)


def duration(seconds) -> str:
    if seconds is None:
        return "n/a"
    return f"{int(seconds) // 60} min {int(seconds) % 60} s" if seconds >= 60 else f"{int(seconds)} s"


def render(report: dict) -> str:
    """The report as Markdown."""
    out = [f"# Repository health: {cell(report['repo'])}", "",
           f"**Status: {report['status']}** · generated {report['generated_at']} · last {report['window_days']} days", ""]
    if report["findings"]:
        out += ["| Level | Rule | Finding |", "| --- | --- | --- |"]
        order = sorted(report["findings"], key=lambda item: -LEVELS[item["level"]])
        out += [f"| {item['level']} | {item['code']} | {cell(item['message'], 300)} |" for item in order]
    else:
        out.append("No rule was triggered.")
    out.append("")

    pulls = report.get("pull_requests")
    out.append("## Pull requests and issues")
    out.append("")
    if pulls is None:
        out.append(f"Pull requests: {ACCESS}.")
    else:
        out.append(f"- Open pull requests: {pulls['open']} ({pulls['drafts']} draft), oldest {pulls['oldest_days']} days.")
    issues = report.get("issues")
    out.append(f"- Open issues: {ACCESS}." if issues is None else f"- Open issues: {issues['open']}, oldest {issues['oldest_days']} days.")
    out.append("")

    flows = report.get("workflows")
    out.append("## Workflows")
    out.append("")
    if flows is None:
        out.append(f"Workflow runs: {ACCESS}.")
    else:
        out.append(f"{flows['total_runs']} runs since {flows['since']}{'' if flows['complete'] else ' (list cut short; totals are a minimum)'}. "
                   f"Wall-clock time of finished runs: {flows['wall_clock_minutes']} minutes. This is not the billed figure: "
                   "GitHub bills each job rounded up to a minute.")
        out += ["", "| Workflow | Runs | Passed | Failed | Cancelled | Pass rate | Median time | Wall-clock min |", "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |"]
        for row in flows["rows"]:
            rate = "n/a" if row["success_rate"] is None else f"{row['success_rate']:.0%}"
            out.append(f"| {cell(row['name'])} | {row['runs']} | {row['success']} | {row['failure']} | {row['cancelled']} | {rate} | {duration(row['median_seconds'])} | {row['wall_clock_minutes']} |")
        if flows["states"]:
            off = sorted(name for name, state in flows["states"].items() if state != "active")
            if off:
                out += ["", "Not active: " + ", ".join(f"{cell(name)} ({cell(flows['states'][name])})" for name in off) + "."]
    out.append("")

    out.append("## Security")
    out.append("")
    settings = report.get("security_settings")
    if settings is None:
        out.append(f"- Security settings: {ACCESS}.")
    else:
        out.append("- Settings: " + ", ".join(f"{cell(name)} {cell(value)}" for name, value in settings.items()) + ".")
    rules = report.get("branch_rules")
    if rules is None:
        out.append(f"- Branch rules: {ACCESS}.")
    else:
        out.append("- Branch rules: " + (", ".join(cell(kind) for kind in rules["types"]) or "none") + ". Required checks: " + (", ".join(cell(name) for name in rules["required_checks"]) or "none") + ".")
    for kind, data in (report.get("alerts") or {}).items():
        label = kind.replace("_", " ").capitalize()
        if data is None:
            out.append(f"- {label} alerts: {ACCESS}.")
        else:
            detail = ", ".join(f"{count} {cell(level)}" for level, count in data["by_severity"].items())
            out.append(f"- {label} alerts open: {data['open']}" + (f" ({detail})." if detail else "."))
            for title, key in (("By tool", "by_tool"), ("Last seen on", "by_ref")):
                split = ", ".join(f"{count} {cell(name)}" for name, count in (data.get(key) or {}).items())
                if split:
                    out.append(f"  - {title}: {split}.")
    out.append("")

    branches = report.get("branches")
    out.append("## Branches")
    out.append("")
    if branches is None:
        out.append(f"Branches: {ACCESS}.")
    else:
        out.append(f"{branches['total']} branches. {len(branches['stale'])} of the {branches['checked_for_age']} checked have had no commit for a long time"
                   + (f"; {branches['not_checked']} were not checked." if branches["not_checked"] else "."))
        out += [f"- {cell(row['name'])}: {row['idle_days']} days" for row in branches["stale"][:20]]
    out.append("")

    upstream = report.get("upstream")
    if upstream is not None:
        out += ["## Upstream", ""]
        if upstream["status"] == "UNKNOWN":
            out.append(f"UNKNOWN: {cell(upstream['reason'])}.")
        else:
            out.append(f"{upstream['status']}: local {cell(upstream['local_version'])}, latest upstream {cell(upstream['latest_upstream'])}, {upstream['releases_behind']} release(s) behind.")
        out.append("")

    if report["unreadable"]:
        out += [f"## {ACCESS}", "", "The token that ran this report could not read the items below. They are not zero; they are unknown.", ""]
        out += [f"- {cell(item['what'])} ({'HTTP ' if isinstance(item['http_status'], int) else ''}{cell(item['http_status'])})" for item in report["unreadable"]]
        out.append("")
    return "\n".join(out)


def main(argv: list[str] | None = None, api=None, now: dt.datetime | None = None, env=None) -> int:
    # The environment is a parameter so that a test running inside GitHub
    # Actions cannot write its made-up report into the real job summary.
    env = os.environ if env is None else env
    parser = argparse.ArgumentParser(description="Write a read-only health report for a GitHub repository.")
    parser.add_argument("--repo", default=env.get("GITHUB_REPOSITORY", ""), help="OWNER/NAME (default: $GITHUB_REPOSITORY)")
    parser.add_argument("--root", default=".", help="repository root, for the config file and the local version")
    parser.add_argument("--config", default=None)
    parser.add_argument("--days", type=int, default=None, help="window in days (default: config or 30)")
    parser.add_argument("--markdown", default=None, help="write the Markdown report to this file")
    parser.add_argument("--json", default=None, help="write the data to this file")
    parser.add_argument("--fail-on", choices=("red", "amber"), default=None)
    args = parser.parse_args(argv)
    if not _REPO.match(args.repo):
        print("repo_health: --repo must be OWNER/NAME", file=sys.stderr)
        return 2
    root = Path(args.root).resolve()
    try:
        config = load_config(Path(args.config).resolve() if args.config else root / CONFIG_NAME)
        if args.days is not None:
            config["window_days"] = args.days
        if not 1 <= int(config["window_days"]) <= 365:
            raise ValueError("window_days must be between 1 and 365")
        report = collect(api or GhApi(), args.repo, config, now or dt.datetime.now(dt.timezone.utc), root)
    except (RuntimeError, ValueError, OSError, json.JSONDecodeError) as error:
        print(f"repo_health: cannot run: {error}", file=sys.stderr)
        return 2
    markdown = render(report)
    if args.markdown:
        Path(args.markdown).write_text(markdown + "\n", "utf-8")
    if args.json:
        Path(args.json).write_text(json.dumps(report, indent=2, sort_keys=True) + "\n", "utf-8")
    summary = env.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as handle:
            handle.write(markdown + "\n")
    else:
        print(markdown)
    if args.fail_on and LEVELS[report["status"]] >= LEVELS[args.fail_on.upper()]:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
