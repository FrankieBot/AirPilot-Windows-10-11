"""Tests for repo_health.py. The GitHub API is replaced by canned answers:
nothing here touches the network, a token or a real repository.

Run: python3 -B -m unittest discover -v -s .github/scripts
"""
import contextlib
import datetime as dt
import io
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import repo_health as rh  # noqa: E402

NOW = dt.datetime(2026, 12, 19, 12, 0, tzinfo=dt.timezone.utc)
REPO = "octo/demo"
SHA = "a" * 40


def ago(days=0, minutes=0):
    return (NOW - dt.timedelta(days=days, minutes=minutes)).strftime("%Y-%m-%dT%H:%M:%SZ")


def run(name, conclusion, branch="main", event="push", days=1, seconds=60, run_id=1):
    return {"id": run_id, "name": name, "conclusion": conclusion, "status": "completed", "head_branch": branch, "event": event,
            "created_at": ago(days), "run_started_at": ago(days), "updated_at": ago(days, -seconds / 60)}


class FakeApi:
    """Answers from a dict of path -> (status, data); unknown paths are 404."""

    def __init__(self, **overrides):
        self.calls = []
        self.answers = {
            f"repos/{REPO}": (200, {"private": False, "default_branch": "main", "archived": False, "security_and_analysis": {
                "secret_scanning": {"status": "enabled"}, "secret_scanning_push_protection": {"status": "enabled"}}}),
            f"repos/{REPO}/rules/branches/main": (200, [{"type": "deletion"}, {"type": "required_status_checks", "parameters": {
                "required_status_checks": [{"context": "Tests"}]}}]),
            f"repos/{REPO}/pulls": (200, []),
            f"repos/{REPO}/issues": (200, []),
            f"repos/{REPO}/actions/runs": (200, {"workflow_runs": [run("Tests", "success", run_id=n) for n in range(6)]}),
            f"repos/{REPO}/actions/workflows": (200, {"workflows": [{"name": "Tests", "state": "active"}]}),
            f"repos/{REPO}/code-scanning/alerts": (200, []),
            f"repos/{REPO}/dependabot/alerts": (200, []),
            f"repos/{REPO}/secret-scanning/alerts": (200, []),
            f"repos/{REPO}/branches": (200, [{"name": "main", "commit": {"sha": SHA}}]),
        }
        for key, value in overrides.items():
            self.answers[f"repos/{REPO}" + ("/" + key.replace("__", "/").replace("_", "-") if key != "repo" else "")] = value

    def get(self, path, params=None):
        self.calls.append((path, dict(params or {})))
        status, data = self.answers.get(path, (404, None))
        if status == 200 and params and params.get("page", 1) > 1:
            empty = {key: [] for key in data} if isinstance(data, dict) else []
            return 200, empty
        return status, data


def collect(api=None, config=None, root=None, tags=lambda url: None):
    settings = dict(rh.DEFAULTS)
    settings.update(config or {})
    return rh.collect(api or FakeApi(), REPO, settings, NOW, root or Path("."), tags=tags)


def codes(report):
    return sorted(item["code"] for item in report["findings"])


class Status(unittest.TestCase):
    def test_healthy_repository_is_green(self):
        report = collect()
        self.assertEqual((report["status"], report["findings"], report["unreadable"]), ("GREEN", [], []))
        self.assertEqual(report["workflows"]["rows"][0]["success_rate"], 1.0)
        self.assertEqual(report["workflows"]["rows"][0]["median_seconds"], 60)
        self.assertEqual(report["workflows"]["wall_clock_minutes"], 6.0)
        self.assertEqual(report["branch_rules"]["required_checks"], ["Tests"])

    def test_failing_default_branch_is_red(self):
        runs = [run("Tests", "success", days=3, run_id=1), run("Tests", "failure", days=1, run_id=2)]
        report = collect(FakeApi(actions__runs=(200, {"workflow_runs": runs})))
        self.assertEqual((report["status"], codes(report)), ("RED", ["R1"]))
        self.assertIn("run 2", report["findings"][0]["message"])

    def test_older_failure_followed_by_a_pass_is_not_red(self):
        runs = [run("Tests", "failure", days=3, run_id=1), run("Tests", "success", days=1, run_id=2)]
        self.assertEqual(collect(FakeApi(actions__runs=(200, {"workflow_runs": runs})))["status"], "GREEN")

    def test_failures_on_pull_requests_and_other_branches_do_not_make_it_red(self):
        runs = [run("Tests", "success", run_id=1), run("Tests", "failure", branch="feature", run_id=2),
                run("Tests", "failure", event="pull_request", run_id=3)]
        self.assertEqual(collect(FakeApi(actions__runs=(200, {"workflow_runs": runs})))["status"], "GREEN")

    def test_low_pass_rate_is_amber_only_with_enough_runs(self):
        few = [run("Tests", "failure", branch="x", run_id=1), run("Tests", "success", run_id=2)]
        self.assertEqual(codes(collect(FakeApi(actions__runs=(200, {"workflow_runs": few})))), [])
        many = [run("Tests", "failure", branch="x", run_id=n) for n in range(4)] + [run("Tests", "success", run_id=9)]
        report = collect(FakeApi(actions__runs=(200, {"workflow_runs": many})))
        self.assertEqual((report["status"], codes(report)), ("AMBER", ["A2"]))
        self.assertIn("1 of 5", report["findings"][0]["message"])

    def test_cancelled_runs_do_not_count_against_the_pass_rate(self):
        runs = [run("Tests", "cancelled", run_id=n) for n in range(9)] + [run("Tests", "success", run_id=20 + n) for n in range(5)]
        report = collect(FakeApi(actions__runs=(200, {"workflow_runs": runs})))
        self.assertEqual(report["status"], "GREEN")
        self.assertEqual(report["workflows"]["rows"][0]["cancelled"], 9)

    def test_old_pull_request_is_amber(self):
        pulls = [{"number": 7, "draft": True, "created_at": ago(20), "updated_at": ago(2), "user": {"login": "octo"}},
                 {"number": 8, "draft": False, "created_at": ago(1), "updated_at": ago(1), "user": {"login": "octo"}}]
        report = collect(FakeApi(pulls=(200, pulls)))
        self.assertEqual((report["status"], codes(report)), ("AMBER", ["A1"]))
        self.assertEqual((report["pull_requests"]["open"], report["pull_requests"]["drafts"], report["pull_requests"]["oldest_days"]), (2, 1, 20))
        self.assertIn("#7", report["findings"][0]["message"])
        self.assertNotIn("#8", report["findings"][0]["message"])

    def test_pull_requests_are_not_counted_as_issues(self):
        issues = [{"number": 1, "created_at": ago(5)}, {"number": 2, "created_at": ago(9), "pull_request": {}}]
        self.assertEqual(collect(FakeApi(issues=(200, issues)))["issues"], {"open": 1, "complete": True, "oldest_days": 5})

    def test_serious_alerts_are_red(self):
        alerts = [{"rule": {"security_severity_level": "high"}}, {"rule": {"security_severity_level": "low"}}]
        report = collect(FakeApi(code_scanning__alerts=(200, alerts)))
        self.assertEqual((report["status"], codes(report)), ("RED", ["R2"]))
        self.assertEqual(report["alerts"]["code_scanning"]["by_severity"], {"high": 1, "low": 1})
        low = collect(FakeApi(dependabot__alerts=(200, [{"security_advisory": {"severity": "medium"}}])))
        self.assertEqual(low["status"], "GREEN")
        secret = collect(FakeApi(secret_scanning__alerts=(200, [{"number": 1}])))
        self.assertEqual(codes(secret), ["R2"])

    def test_code_scanning_alerts_are_split_by_tool_and_branch_without_their_details(self):
        alerts = [
            {"number": 7, "rule": {"id": "py/command-line-injection", "security_severity_level": "high"}, "tool": {"name": "CodeQL"},
             "most_recent_instance": {"ref": "refs/heads/main", "location": {"path": "desktop/native.py", "start_line": 41}}},
            {"number": 8, "rule": {"id": "js/xss", "security_severity_level": "high"}, "tool": {"name": "CodeQL"},
             "most_recent_instance": {"ref": "refs/pull/6/merge", "location": {"path": "ui/app.mjs", "start_line": 9}}},
            {"number": 9, "rule": {"security_severity_level": "low"}, "tool": {"name": "x|<b>@team"}},
        ]
        report = collect(FakeApi(code_scanning__alerts=(200, alerts)))
        found = report["alerts"]["code_scanning"]
        self.assertEqual(found["by_tool"], {"CodeQL": 2, "x|<b>@team": 1})
        self.assertEqual(found["by_ref"], {"refs/heads/main": 1, "refs/pull/6/merge": 1, "unknown": 1})
        text = rh.render(report)
        self.assertIn("  - By tool: 2 CodeQL, 1 x\\|\\<b\\>\\@team.", text)
        self.assertIn("  - Last seen on: 1 refs/heads/main, 1 refs/pull/6/merge, 1 unknown.", text)
        for private in ("py/command-line-injection", "js/xss", "native.py", "app.mjs", "start_line"):
            self.assertNotIn(private, text)
            self.assertNotIn(private, json.dumps(report))

    def test_other_alert_kinds_have_no_tool_or_branch_split(self):
        report = collect(FakeApi(dependabot__alerts=(200, [{"security_advisory": {"severity": "medium"}}])))
        self.assertEqual(report["alerts"]["dependabot"], {"open": 1, "by_severity": {"medium": 1}, "complete": True})
        self.assertNotIn("By tool", rh.render(report))

    def test_workflow_that_must_stay_disabled(self):
        api = FakeApi(actions__workflows=(200, {"workflows": [{"name": "CLA", "state": "active"}]}))
        self.assertEqual(codes(collect(api, {"expect_disabled_workflows": ["CLA"]})), ["R3"])
        api = FakeApi(actions__workflows=(200, {"workflows": [{"name": "CLA", "state": "disabled_manually"}]}))
        self.assertEqual(codes(collect(api, {"expect_disabled_workflows": ["CLA"]})), [])

    def test_workflow_switched_off_by_github(self):
        api = FakeApi(actions__workflows=(200, {"workflows": [{"name": "Weekly", "state": "disabled_inactivity"}]}))
        self.assertEqual(codes(collect(api)), ["A4"])

    def test_unprotected_branch_and_push_protection(self):
        self.assertEqual(codes(collect(FakeApi(rules__branches__main=(200, [])))), ["A5"])
        meta = {"private": False, "default_branch": "main", "security_and_analysis": {"secret_scanning_push_protection": {"status": "disabled"}}}
        self.assertEqual(codes(collect(FakeApi(repo=(200, meta)))), ["A6"])

    def test_required_checks_rule_with_no_checks(self):
        rules = [{"type": "deletion"}, {"type": "required_status_checks", "parameters": {"required_status_checks": []}}]
        self.assertEqual(codes(collect(FakeApi(rules__branches__main=(200, rules)))), ["A7"])

    def test_runs_are_grouped_by_workflow_not_by_run_title(self):
        runs = [dict(run("PR #2", "success", run_id=1), workflow_id=77), dict(run("Scheduled", "success", run_id=2), workflow_id=77),
                dict(run("Loose", "success", run_id=3), workflow_id=99)]
        api = FakeApi(actions__runs=(200, {"workflow_runs": runs}),
                      actions__workflows=(200, {"workflows": [{"id": 77, "name": "CodeQL", "state": "active"}]}))
        rows = {row["name"]: row["runs"] for row in collect(api)["workflows"]["rows"]}
        self.assertEqual(rows, {"CodeQL": 2, "Loose": 1})

    def test_red_wins_over_amber(self):
        runs = [run("Tests", "failure", run_id=2)]
        report = collect(FakeApi(actions__runs=(200, {"workflow_runs": runs}), rules__branches__main=(200, [])))
        self.assertEqual((report["status"], codes(report)), ("RED", ["A5", "R1"]))


class Unreadable(unittest.TestCase):
    def test_what_the_token_cannot_read_is_never_reported_as_zero(self):
        api = FakeApi(code_scanning__alerts=(403, None), dependabot__alerts=(403, None), secret_scanning__alerts=(404, None),
                      rules__branches__main=(403, None),
                      repo=(200, {"private": True, "default_branch": "main", "security_and_analysis": None}))
        report = collect(api)
        self.assertEqual(report["status"], "GREEN")
        self.assertEqual(report["alerts"], {"code_scanning": None, "dependabot": None, "secret_scanning": None})
        self.assertIsNone(report["branch_rules"])
        self.assertEqual(len(report["unreadable"]), 5)
        text = rh.render(report)
        self.assertEqual(text.count(rh.ACCESS), 6)
        self.assertNotIn("alerts open: 0", text)
        self.assertIn("(HTTP 403)", text)

    def test_unreadable_runs_pulls_issues_and_branches(self):
        api = FakeApi(actions__runs=(403, None), pulls=(500, None), issues=(0, None), branches=(403, None), actions__workflows=(403, None))
        report = collect(api)
        self.assertEqual([report[key] for key in ("workflows", "pull_requests", "issues", "branches")], [None] * 4)
        self.assertIn(f"Workflow runs: {rh.ACCESS}", rh.render(report))

    def test_repository_that_cannot_be_read_stops_the_report(self):
        with self.assertRaises(RuntimeError):
            collect(FakeApi(repo=(404, None)))


class Paging(unittest.TestCase):
    def test_reads_more_than_one_page_and_stops_at_the_cap(self):
        class Pages:
            def __init__(self, total):
                self.total, self.pages = total, []

            def get(self, path, params=None):
                self.pages.append(params["page"])
                start = (params["page"] - 1) * 100
                return 200, [{"n": n} for n in range(start, min(start + 100, self.total))]

        api = Pages(250)
        status, items, complete = rh.paged(api, "x")
        self.assertEqual((status, len(items), complete, api.pages), (200, 250, True, [1, 2, 3]))
        api = Pages(100 * rh.MAX_PAGES + 50)
        status, items, complete = rh.paged(api, "x")
        self.assertEqual((len(items), complete, len(api.pages)), (100 * rh.MAX_PAGES, False, rh.MAX_PAGES))

    def test_error_on_a_later_page_marks_the_list_incomplete(self):
        class Breaks:
            def get(self, path, params=None):
                return (200, [{}] * 100) if params["page"] == 1 else (502, None)

        self.assertEqual(rh.paged(Breaks(), "x")[::2], (502, False))


class Branches(unittest.TestCase):
    def test_stale_branches(self):
        branches = [{"name": "main", "commit": {"sha": SHA}}, {"name": "old", "commit": {"sha": "b" * 40}},
                    {"name": "new", "commit": {"sha": "c" * 40}}, {"name": "odd", "commit": {"sha": "../../x"}}]
        api = FakeApi(branches=(200, branches))
        api.answers[f"repos/{REPO}/commits/{'b' * 40}"] = (200, {"commit": {"committer": {"date": ago(90)}}})
        api.answers[f"repos/{REPO}/commits/{'c' * 40}"] = (200, {"commit": {"committer": {"date": ago(3)}}})
        report = collect(api)
        self.assertEqual(report["branches"], {"total": 4, "complete": True, "checked_for_age": 2, "not_checked": 1,
                                              "stale": [{"name": "old", "idle_days": 90}]})
        self.assertFalse(any("../" in path for path, _params in api.calls))


class Upstream(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        (self.root / "package.json").write_text(json.dumps({"version": "1.0.79"}), "utf-8")
        self.spec = {"upstream": {"git_url": "https://example.com/up/stream.git", "local_version": {"file": "package.json", "json_key": "version"}}}

    def test_up_to_date_and_behind(self):
        tags = lambda url: ["v1.0.78", "v1.0.79", "nightly", "v1.0.9"]
        report = collect(config=self.spec, root=self.root, tags=tags)
        self.assertEqual(report["upstream"], {"status": "UP TO DATE", "local_version": "1.0.79", "latest_upstream": "1.0.79", "releases_behind": 0})
        report = collect(config=self.spec, root=self.root, tags=lambda url: ["v1.0.79", "v1.0.80", "v1.1.0"])
        self.assertEqual((report["upstream"]["status"], report["upstream"]["releases_behind"], report["upstream"]["latest_upstream"]), ("BEHIND", 2, "1.1.0"))
        self.assertEqual((report["status"], codes(report)), ("AMBER", ["A3"]))

    def test_unreachable_upstream_is_unknown_not_up_to_date(self):
        report = collect(config=self.spec, root=self.root, tags=lambda url: None)
        self.assertEqual((report["upstream"]["status"], report["status"]), ("UNKNOWN", "GREEN"))
        self.assertIn("UNKNOWN", rh.render(report))

    def test_plain_version_file_and_missing_file(self):
        (self.root / "VERSION").write_text("2.3.4\n", "utf-8")
        self.assertEqual(rh.read_local_version(self.root, {"file": "VERSION"}), "2.3.4")
        self.assertIsNone(rh.read_local_version(self.root, {"file": "nope"}))
        self.assertIsNone(rh.read_local_version(self.root, {"file": "package.json", "json_key": "missing"}))

    def test_only_https_urls_are_passed_to_git(self):
        for url in ("ext::sh -c id", "--upload-pack=id", "file:///etc", "ssh://x/y", "https://x/y; id", ""):
            with self.subTest(url=url):
                self.assertIsNone(rh.ls_remote_tags(url))

    def test_versions(self):
        self.assertEqual(rh.version_tuple("v1.2.10"), (1, 2, 10))
        self.assertGreater(rh.version_tuple("1.0.100"), rh.version_tuple("1.0.99"))
        self.assertIsNone(rh.version_tuple("1.2"))
        self.assertIsNone(rh.version_tuple("v1.2.3-rc1"))


class Rendering(unittest.TestCase):
    def test_untrusted_names_cannot_break_the_table_or_mention_anyone(self):
        runs = [run("Evil | name @octocat <img src=x> [x](http://e)", "failure", run_id=5)]
        text = rh.render(collect(FakeApi(actions__runs=(200, {"workflow_runs": runs}))))
        self.assertNotIn(" @octocat", text)
        self.assertNotRegex(text, r"(?<!\\)<img")
        self.assertIn("\\<img", text)
        self.assertNotIn("[x](", text)
        for line in text.splitlines():
            if line.startswith("| RED"):
                self.assertEqual(len(line.replace("\\|", "").split("|")), 5, line)

    def test_cell(self):
        self.assertEqual(rh.cell(None), "n/a")
        self.assertEqual(rh.cell("a\nb\tc"), "a b c")
        self.assertEqual(len(rh.cell("x" * 500)), 80)
        self.assertEqual(rh.cell("#12"), "#12")

    def test_durations(self):
        self.assertEqual((rh.duration(None), rh.duration(59), rh.duration(75), rh.duration(3600)), ("n/a", "59 s", "1 min 15 s", "60 min 0 s"))

    def test_report_has_every_section(self):
        text = rh.render(collect())
        for heading in ("# Repository health: octo/demo", "**Status: GREEN**", "## Pull requests and issues", "## Workflows", "## Security", "## Branches"):
            self.assertIn(heading, text)
        self.assertNotIn(rh.ACCESS, text)
        self.assertIn("not the billed figure", text)


class CommandLine(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)

    def main(self, *args, api=None, env=None):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = rh.main(["--repo", REPO, "--root", str(self.root), *args], api=api or FakeApi(), now=NOW, env=env or {})
        return code, out.getvalue(), err.getvalue()

    def test_writes_markdown_and_json(self):
        code, out, _err = self.main("--markdown", str(self.root / "r.md"), "--json", str(self.root / "r.json"))
        self.assertEqual(code, 0)
        self.assertIn("**Status: GREEN**", out)
        self.assertIn("**Status: GREEN**", (self.root / "r.md").read_text("utf-8"))
        data = json.loads((self.root / "r.json").read_text("utf-8"))
        self.assertEqual((data["status"], data["repo"], data["generated_at"]), ("GREEN", REPO, "2026-12-19T12:00:00Z"))

    def test_inside_actions_the_report_goes_to_the_job_summary(self):
        # Regression: on a GitHub runner GITHUB_STEP_SUMMARY is always set. The
        # report then belongs in that file and nothing is printed.
        summary = self.root / "summary.md"
        summary.write_text("earlier step\n", "utf-8")
        code, out, _err = self.main(env={"GITHUB_STEP_SUMMARY": str(summary)})
        self.assertEqual((code, out), (0, ""))
        text = summary.read_text("utf-8")
        self.assertTrue(text.startswith("earlier step\n"))
        self.assertIn("**Status: GREEN**", text)

    def test_the_tests_never_touch_the_real_job_summary(self):
        # Regression: these tests once wrote a made-up report into the real
        # summary of the job that ran them.
        real = self.root / "real-summary.md"
        with mock.patch.dict(os.environ, {"GITHUB_STEP_SUMMARY": str(real)}):
            code, out, _err = self.main()
        self.assertEqual(code, 0)
        self.assertIn("**Status: GREEN**", out)
        self.assertFalse(real.exists())

    def test_repo_defaults_to_the_one_actions_names(self):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = rh.main(["--root", str(self.root)], api=FakeApi(), now=NOW, env={"GITHUB_REPOSITORY": REPO})
        self.assertEqual(code, 0)
        self.assertIn(f"# Repository health: {REPO}", out.getvalue())

    def test_fail_on(self):
        red = FakeApi(actions__runs=(200, {"workflow_runs": [run("Tests", "failure")]}))
        self.assertEqual(self.main(api=red)[0], 0)
        self.assertEqual(self.main("--fail-on", "red", api=red)[0], 1)
        amber = FakeApi(rules__branches__main=(200, []))
        self.assertEqual(self.main("--fail-on", "red", api=amber)[0], 0)
        self.assertEqual(self.main("--fail-on", "amber", api=amber)[0], 1)

    def test_bad_input(self):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            self.assertEqual(rh.main(["--repo", "not a repo; id"], api=FakeApi(), now=NOW, env={}), 2)
        self.assertEqual(self.main("--days", "0")[0], 2)
        self.assertEqual(self.main(api=FakeApi(repo=(404, None)))[0], 2)
        (self.root / ".github").mkdir()
        (self.root / ".github" / "repo-maintenance.json").write_text(json.dumps({"repo_health": {"typo_setting": 1}}), "utf-8")
        code, _out, err = self.main()
        self.assertEqual(code, 2)
        self.assertIn("typo_setting", err)

    def test_config_changes_the_window(self):
        (self.root / ".github").mkdir()
        (self.root / ".github" / "repo-maintenance.json").write_text(json.dumps({"repo_health": {"window_days": 7}}), "utf-8")
        api = FakeApi()
        self.assertEqual(self.main(api=api)[0], 0)
        created = [params["created"] for path, params in api.calls if path.endswith("/actions/runs")][0]
        self.assertEqual(created, ">=2026-12-12")


if __name__ == "__main__":
    unittest.main()
