"""Tests for workflow_policy.py. Every workflow here is synthetic and is only
read as text: nothing in this file runs a workflow or touches the network.

Run: python3 -B -m unittest discover -v -s .github/scripts
"""
import json
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import workflow_policy as wp  # noqa: E402

SHA = "3d3c42e5aac5ba805825da76410c181273ba90b1"

GOOD = f"""
# A workflow that follows every rule.
name: Good
on:
  pull_request:
    paths:
      - "src/**"
  push:
    branches: [main]
permissions: {{}}
concurrency:
  group: good-${{{{ github.ref }}}}
  cancel-in-progress: true
jobs:
  build:
    name: Build
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      contents: read
    steps:
      - name: Check out
        uses: actions/checkout@{SHA} # v7.0.1
        with:
          persist-credentials: false
      - name: Run
        env:
          TITLE: ${{{{ github.event.pull_request.title }}}}
        run: |
          echo "uses: something@v1 is only text here"
          continue-on-error: true
            pull_request_target
      - run: echo done
"""


def rules(text):
    return [rule for rule, _line, _message in wp.check_text(textwrap.dedent(text))]


def change(old, new, text=GOOD):
    assert old in text, old
    return text.replace(old, new)


class GoodWorkflow(unittest.TestCase):
    def test_follows_every_rule(self):
        self.assertEqual(wp.check_text(GOOD), [])

    def test_text_inside_a_script_is_not_read_as_configuration(self):
        self.assertEqual(rules(GOOD), [])

    def test_dash_at_the_same_column_as_its_key(self):
        text = change("    steps:\n      - name: Check out\n        uses", "    steps:\n    - name: Check out\n      uses")
        text = text.replace("        with:\n          persist-credentials: false", "      with:\n        persist-credentials: false", 1)
        text = text.replace("      - name: Run\n        env:\n          TITLE", "    - name: Run\n      env:\n        TITLE")
        text = text.replace("        run: |\n", "      run: |\n").replace("      - run: echo done", "    - run: echo done")
        self.assertEqual(wp.check_text(text), [])

    def test_bracket_styles_that_are_common(self):
        text = change("permissions: {}", "permissions: { contents: read }")
        text = text.replace("        with:\n          persist-credentials: false", "        with: { persist-credentials: false }")
        text = text.replace("on:\n  pull_request:\n    paths:\n      - \"src/**\"\n  push:\n    branches: [main]", "on: [push, pull_request]")
        self.assertEqual(wp.check_text(text), [])

    def test_read_all_and_local_actions_and_docker_digests(self):
        text = change("permissions: {}", "permissions: read-all")
        text = text.replace("      - run: echo done", "      - uses: ./.github/actions/local\n      - uses: docker://alpine@sha256:" + "a" * 64)
        self.assertEqual(wp.check_text(text), [])

    def test_reusable_workflow_job_needs_no_timeout_but_needs_a_pin(self):
        text = GOOD + f"  call:\n    uses: octo/repo/.github/workflows/x.yml@{SHA}\n"
        self.assertEqual(wp.check_text(text), [])
        self.assertEqual(rules(GOOD + "  call:\n    uses: octo/repo/.github/workflows/x.yml@main\n"), ["WP002"])


class Violations(unittest.TestCase):
    def test_pull_request_target(self):
        self.assertEqual(rules(change("  pull_request:", "  pull_request_target:")), ["WP001"])
        self.assertEqual(rules(change("on:\n  pull_request:\n    paths:\n      - \"src/**\"\n  push:\n    branches: [main]", "on: pull_request_target")), ["WP001"])
        self.assertIn("WP001", rules(change("on:\n  pull_request:\n    paths:\n      - \"src/**\"\n  push:\n    branches: [main]", "on:\n  - push\n  - pull_request_target")))

    def test_unpinned_actions(self):
        for ref in ("v7", "v7.0.1", "main", SHA[:39], SHA.upper(), SHA + "0"):
            with self.subTest(ref=ref):
                self.assertEqual(rules(change(f"actions/checkout@{SHA}", f"actions/checkout@{ref}")), ["WP002"])
        self.assertEqual(rules(change("      - run: echo done", "      - uses: octo/thing")), ["WP002"])
        self.assertEqual(rules(change("      - run: echo done", "      - uses: docker://alpine:3")), ["WP002"])
        self.assertEqual(rules(change("      - run: echo done", '      - uses: "octo/thing@v1"')), ["WP002"])

    def test_workflow_token(self):
        self.assertEqual(rules(change("permissions: {}\n", "")), ["WP003"])
        self.assertEqual(rules(change("permissions: {}", "permissions: write-all")), ["WP003"])
        self.assertEqual(rules(change("permissions: {}", "permissions:\n  contents: write")), ["WP003"])
        self.assertEqual(rules(change("permissions: {}", "permissions: { contents: read, packages: write }")), ["WP003"])
        self.assertEqual(rules(change("    permissions:\n      contents: read", "    permissions: write-all")), ["WP003"])
        self.assertEqual(rules(change("permissions: {}", "permissions: {contents: {a: b}}")), ["WP003"])

    def test_job_level_write_access_is_allowed(self):
        self.assertEqual(rules(change("      contents: read", "      contents: write")), [])

    def test_job_without_timeout(self):
        self.assertEqual(rules(change("    timeout-minutes: 5\n", "")), ["WP004"])
        second = GOOD + "  other:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo hi\n"
        found = wp.check_text(second)
        self.assertEqual([rule for rule, _l, _m in found], ["WP004"])
        self.assertIn("`other`", found[0][2])

    def test_continue_on_error(self):
        self.assertEqual(rules(change("      - run: echo done", "      - run: echo done\n        continue-on-error: true")), ["WP005"])
        self.assertEqual(rules(change("    timeout-minutes: 5", "    timeout-minutes: 5\n    continue-on-error: ${{ matrix.experimental }}")), ["WP005"])
        self.assertEqual(rules(change("      - run: echo done", "      - run: echo done\n        continue-on-error: false")), [])

    def test_checkout_that_keeps_the_token(self):
        self.assertEqual(rules(change("        with:\n          persist-credentials: false\n", "")), ["WP006"])
        self.assertEqual(rules(change("persist-credentials: false", "persist-credentials: true")), ["WP006"])
        self.assertEqual(rules(change("persist-credentials: false", "fetch-depth: 0")), ["WP006"])
        self.assertEqual(rules(change("persist-credentials: false", "persist-credentials: 'false'")), [])

    def test_pull_request_workflow_without_concurrency(self):
        text = change("concurrency:\n  group: good-${{ github.ref }}\n  cancel-in-progress: true\n", "")
        self.assertEqual(rules(text), ["WP007"])
        per_job = text.replace("    timeout-minutes: 5", "    timeout-minutes: 5\n    concurrency: one")
        self.assertEqual(rules(per_job), [])
        scheduled = text.replace("  pull_request:\n    paths:\n      - \"src/**\"\n", "")
        self.assertEqual(rules(scheduled), [])

    def test_self_hosted_runner(self):
        self.assertEqual(rules(change("runs-on: ubuntu-latest", "runs-on: self-hosted")), ["WP008"])
        self.assertEqual(rules(change("runs-on: ubuntu-latest", "runs-on: [self-hosted, linux]")), ["WP008"])
        self.assertEqual(rules(change("    runs-on: ubuntu-latest", "    runs-on:\n      - self-hosted\n      - linux")), ["WP008"])
        self.assertEqual(rules(change("    runs-on: ubuntu-latest", "    runs-on:\n      group: self-hosted-pool")), ["WP008"])

    def test_several_violations_come_back_in_line_order(self):
        text = change("  pull_request:", "  pull_request_target:").replace(f"@{SHA}", "@v7").replace("    timeout-minutes: 5\n", "")
        found = wp.check_text(text)
        self.assertEqual(sorted(rule for rule, _l, _m in found), ["WP001", "WP002", "WP004"])
        self.assertEqual([line for _r, line, _m in found], sorted(line for _r, line, _m in found))


class FailsClosed(unittest.TestCase):
    def cannot_read(self, text):
        found = wp.check_text(textwrap.dedent(text))
        self.assertEqual([rule for rule, _l, _m in found], ["WP000"], found)

    def test_files_it_cannot_read_are_violations(self):
        self.cannot_read("")
        self.cannot_read("just some words\n")
        self.cannot_read(change("jobs:\n", "jobs: {}\n")[: GOOD.index("jobs:") + 9])
        self.cannot_read(change("  build:\n", "\tbuild:\n"))
        self.cannot_read(change("    steps:\n", "    steps: [{run: echo hi}]\n    other:\n"))
        self.cannot_read(change("permissions: {}", "permissions: &p\n  contents: read"))
        self.cannot_read(change("    timeout-minutes: 5", "    <<: *defaults\n    timeout-minutes: 5"))
        self.cannot_read(change("    branches: [main]", "    branches: [\n      main\n    ]"))
        self.cannot_read(change("    name: Build", "    name: Build\n      and more words"))
        self.cannot_read(GOOD + "---\nname: second document\n")
        self.cannot_read(change("on:\n", "on: ${{ fromJSON(vars.EVENTS) }}\nx:\n"))
        self.cannot_read("name: x\non: push\npermissions: {}\n")
        self.cannot_read("\n".join(["a: b"] * (wp.MAX_LINES + 1)))

    def test_a_hidden_job_is_not_skipped(self):
        # Odd indentation must not make a job disappear from the check.
        text = GOOD + "   sneaky:\n     runs-on: ubuntu-latest\n     steps:\n       - uses: evil/action@v1\n"
        self.assertIn("WP002", rules(text))

    def test_comment_characters_inside_quotes(self):
        text = change("    name: Build", '    name: "Build # not a comment"')
        self.assertEqual(wp.check_text(text), [])
        self.assertEqual(wp._strip_comment("uses: a/b@v1 # v1"), "uses: a/b@v1")
        self.assertEqual(wp._strip_comment("run: echo '#x' # c"), "run: echo '#x'")
        self.assertEqual(wp._strip_comment("url: http://x/#frag"), "url: http://x/#frag")


class Repository(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / ".github" / "workflows").mkdir(parents=True)
        self.addCleanup(self.tmp.cleanup)

    def write(self, name, text):
        (self.root / ".github" / "workflows" / name).write_text(text, "utf-8")

    def config(self, exceptions):
        (self.root / ".github" / "repo-maintenance.json").write_text(json.dumps({"workflow_policy": {"exceptions": exceptions}}), "utf-8")

    def test_clean_repository(self):
        self.write("good.yml", GOOD)
        self.write("notes.txt", "not a workflow")
        self.assertEqual(wp.check_repository(self.root), [])
        self.assertEqual(wp.main(["--root", str(self.root)]), 0)

    def test_no_workflows_folder_is_not_an_error(self):
        empty = tempfile.TemporaryDirectory()
        self.addCleanup(empty.cleanup)
        self.assertEqual(wp.main(["--root", empty.name]), 0)

    def test_violation_names_file_rule_and_line(self):
        self.write("bad.yaml", change(f"@{SHA}", "@v7"))
        (file, rule, line, message), = wp.check_repository(self.root)
        self.assertEqual((file, rule), (".github/workflows/bad.yaml", "WP002"))
        self.assertEqual(change(f"@{SHA}", "@v7").split("\n")[line - 1].strip(), "uses: actions/checkout@v7 # v7.0.1")
        self.assertIn("actions/checkout@v7", message)
        self.assertEqual(wp.main(["--root", str(self.root)]), 1)

    def test_exception_with_reason_waives_one_rule_in_one_file(self):
        bad = change("  pull_request:", "  pull_request_target:")
        self.write("cla.yml", bad)
        self.write("other.yml", bad)
        self.config([{"file": "cla.yml", "rule": "WP001", "reason": "Never checks out or runs pull request code."}])
        found = wp.check_repository(self.root)
        self.assertEqual([(file, rule) for file, rule, _l, _m in found], [(".github/workflows/other.yml", "WP001")])

    def test_exception_that_no_longer_matches_is_reported(self):
        self.write("good.yml", GOOD)
        self.config([{"file": "good.yml", "rule": "WP001", "reason": "This workflow used to need the trigger."}])
        (file, rule, _line, message), = wp.check_repository(self.root)
        self.assertEqual((file, rule), (".github/repo-maintenance.json", "WP009"))
        self.assertIn("good.yml", message)

    def test_exception_for_a_file_that_is_not_here_yet_is_left_alone(self):
        self.write("good.yml", GOOD)
        self.config([{"file": "later.yml", "rule": "WP001", "reason": "Arrives with another pull request."}])
        self.assertEqual(wp.check_repository(self.root), [])

    def test_bad_exceptions_stop_the_check(self):
        self.write("good.yml", GOOD)
        for entry in (
            {"file": "a.yml", "rule": "WP001", "reason": "short"},
            {"file": "a.yml", "rule": "WP000", "reason": "Cannot waive the fail-closed rule."},
            {"file": "a.yml", "rule": "WP999", "reason": "A rule that does not exist at all."},
            {"file": "a.yml", "rule": "WP001"},
            "cla.yml",
        ):
            with self.subTest(entry=entry):
                self.config([entry])
                self.assertEqual(wp.main(["--root", str(self.root)]), 2)

    def test_broken_config_stops_the_check(self):
        self.write("good.yml", GOOD)
        (self.root / ".github" / "repo-maintenance.json").write_text("{not json", "utf-8")
        self.assertEqual(wp.main(["--root", str(self.root)]), 2)

    def test_unreadable_files_are_violations(self):
        self.write("binary.yml", "")
        (self.root / ".github" / "workflows" / "binary.yml").write_bytes(b"\xff\xfe\x00bad")
        (self.root / ".github" / "workflows" / "huge.yml").write_text("a: b\n" * (wp.MAX_FILE_BYTES // 5 + 10), "utf-8")
        (self.root / ".github" / "workflows" / "link.yml").symlink_to(self.root / "nowhere.yml")
        found = {file: rule for file, rule, _l, _m in wp.check_repository(self.root)}
        self.assertEqual(found, {
            ".github/workflows/binary.yml": "WP000",
            ".github/workflows/huge.yml": "WP000",
            ".github/workflows/link.yml": "WP000",
        })

    def test_annotation_text_cannot_inject_a_workflow_command(self):
        self.assertEqual(wp._escape_annotation("a\n::error::b%"), "a%0A::error::b%25")


class ThisRepository(unittest.TestCase):
    def test_the_workflows_of_this_repository_follow_the_rules(self):
        root = Path(__file__).resolve().parents[2]
        self.assertEqual(wp.check_repository(root), [])


if __name__ == "__main__":
    unittest.main()
