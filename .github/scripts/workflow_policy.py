#!/usr/bin/env python3
"""Checks every GitHub Actions workflow in this repository against a short
list of rules, and fails when one is broken.

Standard library only: no network, no secrets, nothing to install. It reads
`.github/workflows/*.yml` and never runs anything from them.

Rules (each can be excepted per file in `.github/repo-maintenance.json`, with
a written reason):

  WP000  the file could not be read safely (the check fails closed)
  WP001  no `pull_request_target` trigger
  WP002  every action is pinned to a full 40-character commit SHA
  WP003  the workflow-level token is empty or read-only
  WP004  every job has `timeout-minutes`
  WP005  no `continue-on-error`
  WP006  every `actions/checkout` sets `persist-credentials: false`
  WP007  a workflow that runs on pull requests has a `concurrency` group
  WP008  no self-hosted runners
  WP009  an exception in the config file no longer matches its workflow

Usage:
  python3 .github/scripts/workflow_policy.py [--root DIR] [--config FILE]

Exit status: 0 no violations, 1 violations, 2 the check itself could not run.
See docs/repository-automation/SECURITY-BASELINE.md.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path

FRAMEWORK_VERSION = "1.0.0"
CONFIG_NAME = ".github/repo-maintenance.json"
RULES = {
    "WP000": "the file could not be read safely",
    "WP001": "pull_request_target trigger",
    "WP002": "action not pinned to a full commit SHA",
    "WP003": "workflow-level token is not empty or read-only",
    "WP004": "job without timeout-minutes",
    "WP005": "continue-on-error",
    "WP006": "actions/checkout without persist-credentials: false",
    "WP007": "pull request workflow without a concurrency group",
    "WP008": "self-hosted runner",
    "WP009": "exception that matches nothing",
}
MAX_FILE_BYTES = 512 * 1024
MAX_LINES = 5000

_KEY = r"""(?:"[^"]*"|'[^']*'|[A-Za-z0-9_.\-/]+)"""
_MAP_LINE = re.compile(rf"^(?P<key>{_KEY}):(?:[ ]+(?P<value>.*))?$")
_BLOCK_SCALAR = re.compile(r"^[|>][+\-0-9]{0,2}$")
_SHA = re.compile(r"^[0-9a-f]{40}$")
_DOCKER_DIGEST = re.compile(r"@sha256:[0-9a-f]{64}$")
_PR_EVENTS = ("pull_request", "pull_request_target")


class ParseError(Exception):
    def __init__(self, line: int, message: str):
        super().__init__(message)
        self.line = line
        self.message = message


class Node:
    """One `key: value` line or one `- item` line of a workflow file."""

    __slots__ = ("kind", "key", "value", "col", "line", "children")

    def __init__(self, kind: str, key: str, value: str, col: int, line: int):
        self.kind = kind          # "key" or "item"
        self.key = key
        self.value = value
        self.col = col
        self.line = line
        self.children: list[Node] = []

    def child(self, key: str) -> "Node | None":
        for node in self.children:
            if node.kind == "key" and node.key == key:
                return node
        return None

    def items(self) -> list["Node"]:
        return [node for node in self.children if node.kind == "item"]

    def walk(self):
        yield self
        for node in self.children:
            yield from node.walk()


def _strip_comment(text: str) -> str:
    """Removes a trailing ` # comment` that is outside quotes."""
    quote = ""
    for index, char in enumerate(text):
        if quote:
            if char == quote:
                quote = ""
        elif char in "\"'":
            quote = char
        elif char == "#" and (index == 0 or text[index - 1] in " \t"):
            return text[:index].rstrip()
    return text.rstrip()


def _unquote(text: str) -> str:
    text = text.strip()
    if len(text) >= 2 and text[0] == text[-1] and text[0] in "\"'":
        return text[1:-1]
    return text


def parse(text: str) -> Node:
    """Reads the block-style YAML that workflows are written in.

    This is not a YAML parser. It understands `key: value`, `- item`, comments
    and block scalars (`run: |`), and refuses everything else, so that a file
    it cannot read is reported instead of being passed unchecked.
    """
    lines = text.split("\n")
    if len(lines) > MAX_LINES:
        raise ParseError(1, f"more than {MAX_LINES} lines")
    root = Node("key", "", "", -1, 0)
    stack = [root]
    scalar_col: int | None = None      # inside a block scalar deeper than this
    for number, raw in enumerate(lines, start=1):
        if "\t" in raw[: len(raw) - len(raw.lstrip())]:
            raise ParseError(number, "tab used for indentation")
        stripped = raw.strip()
        col = len(raw) - len(raw.lstrip(" "))
        if scalar_col is not None:
            if not stripped or col > scalar_col:
                continue
            scalar_col = None
        if not stripped or stripped.startswith("#"):
            continue
        if stripped in ("---", "...") and col == 0:
            if len(root.children) > 0:
                raise ParseError(number, "more than one YAML document")
            continue
        body = _strip_comment(stripped)
        if body.startswith("- ") or body == "-":
            rest = body[2:].strip() if body != "-" else ""
            while stack[-1].col > col or (
                stack[-1].col == col and (stack[-1].kind == "item" or stack[-1].value)
            ):
                stack.pop()
            item = Node("item", "", "", col, number)
            stack[-1].children.append(item)
            stack.append(item)
            if not rest:
                continue
            if rest.startswith(("- ", "&", "*", "? ")):
                raise ParseError(number, "nested list, anchor or alias")
            inner_col = col + 1 + (len(body[1:]) - len(body[1:].lstrip(" ")))
            # `- "text: more"`, `- {a: b}` and `- [a]` are values, not `key: value`.
            match = None if rest.startswith(("{", "[", '"', "'")) else _MAP_LINE.match(rest)
            if match:
                node = _key_node(match, inner_col, number)
                item.children.append(node)
                stack.append(node)
                if _BLOCK_SCALAR.match(node.value):
                    scalar_col = inner_col
            else:
                item.value = rest
                if _BLOCK_SCALAR.match(rest):
                    scalar_col = col
            continue
        match = _MAP_LINE.match(body)
        if not match:
            raise ParseError(number, "line is not `key: value` or `- item`")
        while stack[-1].col >= col:
            stack.pop()
        parent = stack[-1]
        if parent.kind == "key" and parent.value and parent is not root:
            raise ParseError(number, "value continues on the next line")
        node = _key_node(match, col, number)
        parent.children.append(node)
        stack.append(node)
        if _BLOCK_SCALAR.match(node.value):
            scalar_col = col
    return root


def _key_node(match: "re.Match[str]", col: int, line: int) -> Node:
    key = _unquote(match.group("key"))
    value = (match.group("value") or "").strip()
    if key == "<<" or value.startswith(("&", "*")):
        raise ParseError(line, "YAML anchor, alias or merge key")
    if value.startswith(("{", "[")) and not value.endswith(("}", "]")):
        raise ParseError(line, "list or mapping in brackets continues on the next line")
    return Node("key", key, value, col, line)


def _flow_map(value: str) -> dict[str, str] | None:
    """`{a: b, c: d}` as a dict; None when the value is not that simple."""
    value = value.strip()
    if not (value.startswith("{") and value.endswith("}")):
        return None
    inner = value[1:-1].strip()
    result: dict[str, str] = {}
    if not inner:
        return result
    for part in inner.split(","):
        if ":" not in part or "{" in part or "[" in part:
            return None
        key, _, item = part.partition(":")
        result[_unquote(key)] = _unquote(item)
    return result


def _flow_list(value: str) -> list[str] | None:
    value = value.strip()
    if not (value.startswith("[") and value.endswith("]")):
        return None
    inner = value[1:-1].strip()
    if "[" in inner or "{" in inner:
        return None
    return [_unquote(part) for part in inner.split(",") if part.strip()]


def _mapping(node: Node, what: str) -> dict[str, str]:
    """The entries of a mapping node written in block or bracket style."""
    if node.value:
        flow = _flow_map(node.value)
        if flow is None:
            raise ParseError(node.line, f"cannot read `{what}` written this way")
        return flow
    return {child.key: _unquote(child.value) for child in node.children if child.kind == "key"}


def _triggers(root: Node) -> list[str]:
    node = root.child("on")
    if node is None:
        raise ParseError(1, "no `on:` section")
    if node.value:
        flow = _flow_list(node.value)
        if flow is not None:
            return flow
        if re.fullmatch(r"[A-Za-z_]+", _unquote(node.value)):
            return [_unquote(node.value)]
        raise ParseError(node.line, "cannot read `on:` written this way")
    names = [child.key for child in node.children if child.kind == "key"]
    names += [_unquote(item.value) for item in node.items() if item.value]
    if not names:
        raise ParseError(node.line, "`on:` lists no events")
    return names


def _uses_pinned(value: str) -> bool:
    target = _unquote(value)
    if target.startswith("./"):
        return True
    if target.startswith("docker://"):
        return bool(_DOCKER_DIGEST.search(target))
    if "@" not in target:
        return False
    return bool(_SHA.match(target.rsplit("@", 1)[1]))


def check_text(text: str) -> list[tuple[str, int, str]]:
    """Every violation in one workflow, as (rule, line, message)."""
    try:
        root = parse(text)
        return _check(root)
    except ParseError as error:
        return [("WP000", error.line, f"{error.message}; write it in plain block style so the check can read it")]


def _check(root: Node) -> list[tuple[str, int, str]]:
    found: list[tuple[str, int, str]] = []
    triggers = _triggers(root)
    on_line = root.child("on").line
    if "pull_request_target" in triggers:
        found.append(("WP001", on_line, "runs on pull_request_target, which gives a pull request from a fork a token with write access"))

    permissions = root.child("permissions")
    if permissions is None:
        found.append(("WP003", 1, "no workflow-level `permissions:`; add `permissions: {}` and give each job what it needs"))
    else:
        scalar = _unquote(permissions.value)
        if scalar in ("read-all",):
            pass
        elif scalar and _flow_map(scalar) is None:
            found.append(("WP003", permissions.line, f"workflow-level permissions is `{scalar}`"))
        else:
            for name, level in _mapping(permissions, "permissions").items():
                if level not in ("read", "none"):
                    found.append(("WP003", permissions.line, f"workflow-level `{name}: {level}`; move write access to the one job that needs it"))

    jobs = root.child("jobs")
    if jobs is None or jobs.value or not jobs.children:
        raise ParseError(jobs.line if jobs else 1, "no `jobs:` section in block style")
    all_jobs_have_concurrency = True
    for job in jobs.children:
        if job.kind != "key":
            raise ParseError(job.line, "unexpected list under `jobs:`")
        if job.value:
            raise ParseError(job.line, f"job `{job.key}` is not written in block style")
        reusable = job.child("uses") is not None
        if not reusable and job.child("timeout-minutes") is None:
            found.append(("WP004", job.line, f"job `{job.key}` has no `timeout-minutes`"))
        if job.child("concurrency") is None:
            all_jobs_have_concurrency = False
        job_permissions = job.child("permissions")
        if job_permissions is not None and _unquote(job_permissions.value) == "write-all":
            found.append(("WP003", job_permissions.line, f"job `{job.key}` asks for `write-all`"))
        runner = job.child("runs-on")
        if runner is not None:
            labels = runner.value + " " + " ".join(node.value + " " + node.key for node in runner.walk())
            if "self-hosted" in labels:
                found.append(("WP008", runner.line, f"job `{job.key}` runs on a self-hosted runner"))
        steps = job.child("steps")
        if steps is not None and steps.value:
            raise ParseError(steps.line, "`steps:` is not written in block style")

    if any(event in triggers for event in _PR_EVENTS):
        if root.child("concurrency") is None and not all_jobs_have_concurrency:
            found.append(("WP007", on_line, "runs on pull requests but has no `concurrency` group, so every push starts another full run"))

    for node in root.walk():
        if node.kind != "key":
            continue
        if node.key == "continue-on-error" and _unquote(node.value) != "false":
            found.append(("WP005", node.line, "`continue-on-error` hides a failing step or job"))
        if node.key == "uses" and not _uses_pinned(node.value):
            found.append(("WP002", node.line, f"`{_unquote(node.value)}` is not pinned to a full commit SHA"))

    for node in root.walk():
        if node.kind != "item":
            continue
        uses = node.child("uses")
        if uses is None or not re.match(r"actions/checkout@", _unquote(uses.value)):
            continue
        with_node = node.child("with")
        value = _mapping(with_node, "with").get("persist-credentials") if with_node is not None else None
        if value != "false":
            found.append(("WP006", uses.line, "`actions/checkout` leaves the token in .git/config; add `persist-credentials: false`"))
    return sorted(found, key=lambda item: (item[1], item[0]))


def load_exceptions(config_path: Path) -> list[dict]:
    """The `workflow_policy.exceptions` list of the config file, validated."""
    if not config_path.is_file():
        return []
    data = json.loads(config_path.read_text("utf-8"))
    entries = data.get("workflow_policy", {}).get("exceptions", [])
    if not isinstance(entries, list):
        raise ValueError("workflow_policy.exceptions must be a list")
    for entry in entries:
        if not isinstance(entry, dict) or set(entry) != {"file", "rule", "reason"}:
            raise ValueError("each exception needs exactly `file`, `rule` and `reason`")
        if entry["rule"] not in RULES or entry["rule"] in ("WP000", "WP009"):
            raise ValueError(f"exception names an unknown or non-waivable rule: {entry['rule']}")
        if not isinstance(entry["reason"], str) or len(entry["reason"].strip()) < 20:
            raise ValueError(f"exception for {entry['file']} {entry['rule']} needs a real reason (20 characters or more)")
    return entries


def check_repository(root: Path, config_path: Path | None = None) -> list[tuple[str, str, int, str]]:
    """Every violation in the repository, as (file, rule, line, message)."""
    config_path = config_path or root / CONFIG_NAME
    exceptions = load_exceptions(config_path)
    used = [False] * len(exceptions)
    results: list[tuple[str, str, int, str]] = []
    folder = root / ".github" / "workflows"
    files = sorted(p for p in folder.glob("*") if p.suffix in (".yml", ".yaml")) if folder.is_dir() else []
    for path in files:
        name = path.name
        relative = f".github/workflows/{name}"
        if path.is_symlink() or not path.is_file():
            results.append((relative, "WP000", 1, "not a regular file"))
            continue
        if path.stat().st_size > MAX_FILE_BYTES:
            results.append((relative, "WP000", 1, "file is too large to check"))
            continue
        try:
            text = path.read_text("utf-8")
        except (OSError, UnicodeDecodeError) as error:
            results.append((relative, "WP000", 1, f"cannot read the file: {error.__class__.__name__}"))
            continue
        for rule, line, message in check_text(text):
            waived = False
            for index, entry in enumerate(exceptions):
                if entry["file"] == name and entry["rule"] == rule:
                    used[index] = True
                    waived = True
            if not waived:
                results.append((relative, rule, line, message))
    present = {path.name for path in files}
    for index, entry in enumerate(exceptions):
        # An exception for a file that is not here yet (it arrives with another
        # pull request) is left alone; one for a file that no longer breaks the
        # rule is stale and has to go.
        if not used[index] and entry["file"] in present:
            results.append((CONFIG_NAME, "WP009", 1, f"the exception for {entry['file']} {entry['rule']} matches nothing; remove it"))
    return results


def _escape_annotation(text: str) -> str:
    return text.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Check the workflow files against the repository's rules.")
    parser.add_argument("--root", default=".", help="repository root (default: current directory)")
    parser.add_argument("--config", default=None, help=f"config file (default: {CONFIG_NAME})")
    args = parser.parse_args(argv)
    root = Path(args.root).resolve()
    try:
        results = check_repository(root, Path(args.config).resolve() if args.config else None)
    except (ValueError, OSError, json.JSONDecodeError) as error:
        print(f"workflow_policy: cannot run: {error}", file=sys.stderr)
        return 2
    folder = root / ".github" / "workflows"
    count = len([p for p in folder.glob("*") if p.suffix in (".yml", ".yaml")]) if folder.is_dir() else 0
    annotate = os.environ.get("GITHUB_ACTIONS") == "true"
    for file, rule, line, message in results:
        print(f"{file}:{line}: {rule} {message}")
        if annotate:
            print(f"::error file={file},line={line},title={rule} {RULES[rule]}::{_escape_annotation(message)}")
    if results:
        print(f"\nworkflow_policy {FRAMEWORK_VERSION}: {len(results)} violation(s) in {count} workflow file(s).")
        return 1
    print(f"workflow_policy {FRAMEWORK_VERSION}: {count} workflow file(s), no violations.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
