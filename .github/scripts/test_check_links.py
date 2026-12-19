"""Simulated cases for check_links.py. No network: every case builds a small
made-up repository in a temporary folder.

Run from the repository root:

    python -B -m unittest discover -v -s .github/scripts -p "test_*.py"
"""

from __future__ import annotations

import io
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import check_links as links  # noqa: E402

REPO = "FrankieBot/AirPilot-Windows-10-11"
OWN = "https://github.com/FrankieBot/AirPilot-Windows-10-11"


class Case(unittest.TestCase):
    """A temporary repository that each test fills with its own files."""

    def setUp(self):
        self._folder = tempfile.TemporaryDirectory()
        self.addCleanup(self._folder.cleanup)
        self.root = self._folder.name

    def write(self, path, text="", raw=None):
        full = os.path.join(self.root, *path.split("/"))
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "wb") as handle:
            handle.write(raw if raw is not None else text.encode("utf-8"))
        return full

    def check(self, repo=REPO, branch="main"):
        checker = links.Checker(self.root, repo, branch)
        checker.run()
        return checker

    def reasons(self, **options):
        return [(found.path, found.line, found.target, found.reason) for found in self.check(**options).findings]

    def broken(self, **options):
        return [found.target for found in self.check(**options).findings]

    def run_main(self, *arguments, env=None):
        out = io.StringIO()
        code = links.main(["--root", self.root, *arguments], out=out, env=env if env is not None else {})
        return code, out.getvalue()


class RelativeLinks(Case):
    def test_links_that_resolve_are_not_reported(self):
        self.write("README.md", "[guide](docs/Guide.md) ![logo](assets/logo.png) [folder](docs/) [same](./README.md)")
        self.write("docs/Guide.md", "# Guide\n[back](../README.md)")
        self.write("assets/logo.png", raw=b"\x89PNG")
        checker = self.check()
        self.assertEqual(checker.findings, [])
        self.assertEqual(checker.links, 5)

    def test_a_missing_file_is_reported_with_its_line(self):
        self.write("README.md", "first line\n\nSee [the plan](docs/Plan.md).")
        self.assertEqual(self.reasons(), [("README.md", 3, "docs/Plan.md", "no such file or folder")])

    def test_a_name_that_differs_only_in_case_is_reported(self):
        self.write("README.md", "[roadmap](ROADMAP.md)")
        self.write("Roadmap.md", "# Roadmap")
        found = self.reasons()
        self.assertEqual(len(found), 1)
        self.assertIn("'Roadmap.md'", found[0][3])

    def test_a_link_is_resolved_from_the_folder_of_its_file(self):
        self.write("docs/readme/README_en.md", "[license](../../LICENSE.md) [wrong](../LICENSE.md)")
        self.write("LICENSE.md", "license")
        self.assertEqual(self.broken(), ["../LICENSE.md"])

    def test_a_link_that_starts_with_a_slash_is_resolved_from_the_root(self):
        self.write("docs/a.md", "[ok](/README.md) [missing](/nothing.md)")
        self.write("README.md", "# Top")
        self.assertEqual(self.broken(), ["/nothing.md"])

    def test_a_link_cannot_leave_the_repository(self):
        outside = os.path.join(os.path.dirname(self.root), "outside-" + os.path.basename(self.root) + ".md")
        with open(outside, "w", encoding="utf-8") as handle:
            handle.write("# Outside")
        self.addCleanup(os.remove, outside)
        self.write("README.md", f"[out](../{os.path.basename(outside)}) [far](../../../../etc/passwd)")
        found = self.reasons()
        self.assertEqual([item[3] for item in found], ["points outside the repository"] * 2)

    def test_percent_encoding_a_query_and_a_title_are_understood(self):
        self.write("README.md", '[a](docs/My%20Notes.md) [b](docs/Plain.md?plain=1) [c](docs/Plain.md "A title")')
        self.write("docs/My Notes.md", "x")
        self.write("docs/Plain.md", "x")
        self.assertEqual(self.broken(), [])

    def test_angle_brackets_and_parentheses_in_a_destination(self):
        self.write("README.md", "[a](<docs/My Notes.md>) [b](docs/Notes_(old).md) [c](docs/Notes\\(new\\).md)")
        self.write("docs/My Notes.md", "x")
        self.write("docs/Notes_(old).md", "x")
        self.write("docs/Notes(new).md", "x")
        self.assertEqual(self.broken(), [])

    def test_a_backslash_path_is_reported(self):
        self.write("README.md", "[a](docs\\Guide.md)")
        self.write("docs/Guide.md", "x")
        self.assertIn("backslash", self.reasons()[0][3])

    def test_an_image_inside_a_link_checks_both(self):
        self.write("README.md", "[![demo](assets/missing.webp)](docs/missing.md)")
        self.assertEqual(self.broken(), ["assets/missing.webp", "docs/missing.md"])

    def test_reference_definitions_and_html_attributes_are_checked(self):
        self.write(
            "README.md",
            '[text][ref]\n\n[ref]: docs/missing-a.md\n<a href="docs/missing-b.md">b</a> <img src=\'assets/missing-c.png\'>',
        )
        self.assertEqual(self.broken(), ["docs/missing-a.md", "docs/missing-b.md", "assets/missing-c.png"])

    def test_the_same_broken_link_twice_is_reported_twice(self):
        self.write("README.md", "[a](gone.md)\n[b](gone.md)")
        self.assertEqual([item[1] for item in self.reasons()], [1, 2])


class WhatIsNotALink(Case):
    def test_other_sites_mail_and_phone_links_are_not_checked(self):
        self.write(
            "README.md",
            "[a](https://example.com/x.md) [b](http://example.com) [c](mailto:someone@example.com) "
            "[d](tel:+10000000000) [e](//example.com/x) <https://example.com/y>",
        )
        checker = self.check()
        self.assertEqual(checker.findings, [])
        self.assertEqual(checker.links, 0)
        self.assertEqual(checker.external, 5)

    def test_code_blocks_and_code_spans_are_skipped(self):
        self.write(
            "README.md",
            "```md\n[a](gone-1.md)\n```\n\n~~~\n[b](gone-2.md)\n~~~\n\nUse `[c](gone-3.md)` and ``[d](gone-4.md)``.\n[e](gone-5.md)",
        )
        self.assertEqual(self.broken(), ["gone-5.md"])

    def test_a_longer_fence_is_not_closed_by_a_shorter_one(self):
        self.write("README.md", "````\n```\n[a](gone-1.md)\n```\n[b](gone-2.md)\n````\n[c](gone-3.md)")
        self.assertEqual(self.broken(), ["gone-3.md"])

    def test_three_backticks_used_as_a_code_span_do_not_open_a_block(self):
        self.write("README.md", "```not a block```\n[a](gone.md)")
        self.assertEqual(self.broken(), ["gone.md"])

    def test_html_comments_are_skipped_even_across_lines(self):
        self.write("README.md", "<!-- [a](gone-1.md) -->\n<!--\n[b](gone-2.md)\n-->\n[c](gone-3.md) <!-- [d](gone-4.md) -->")
        self.assertEqual(self.broken(), ["gone-3.md"])

    def test_plain_brackets_and_empty_destinations_are_ignored(self):
        self.write("README.md", "[not a link] and [empty]() and a(b) and ](")
        self.assertEqual(self.check().findings, [])

    def test_files_that_are_not_documents_are_not_read(self):
        self.write("notes.txt", "[a](gone.md)")
        self.write("src/app.py", "# [a](gone.md)")
        self.write("vendor/README.md", "[a](gone.md)")
        self.write("node_modules/x/README.md", "[a](gone.md)")
        self.write(".git/README.md", "[a](gone.md)")
        checker = self.check()
        self.assertEqual((checker.findings, checker.files), ([], 0))


class Anchors(Case):
    def test_headings_get_the_anchors_github_gives_them(self):
        cases = {
            "Hello World": "hello-world",
            "2. Arranque y pruebas reproducibles": "2-arranque-y-pruebas-reproducibles",
            "6. Plan de trabajo hasta una versión validada": "6-plan-de-trabajo-hasta-una-versión-validada",
            "What's new? (0.4)": "whats-new-04",
            "snake_case and kebab-case": "snake_case-and-kebab-case",
            "0.3 · ce493d9": "03--ce493d9",
            "日本語の見出し": "日本語の見出し",
            "مرحبا بالعالم": "مرحبا-بالعالم",
        }
        for heading, anchor in cases.items():
            with self.subTest(heading=heading):
                self.assertEqual(links.github_slug(heading), anchor)

    def test_a_link_to_a_heading_of_another_file(self):
        self.write("README.md", "[ok](docs/Guide.md#how-to-install) [gone](docs/Guide.md#how-to-uninstall)")
        self.write("docs/Guide.md", "# Guide\n\n## How to install\n")
        found = self.reasons()
        self.assertEqual([item[2] for item in found], ["docs/Guide.md#how-to-uninstall"])
        self.assertIn("#how-to-uninstall in docs/Guide.md", found[0][3])

    def test_a_link_to_a_heading_of_the_same_file(self):
        self.write("README.md", "# Top\n\n## Next steps\n\n[ok](#next-steps) [ok too](#top) [gone](#previous-steps)")
        self.assertEqual(self.broken(), ["#previous-steps"])

    def test_formatting_in_a_heading_is_not_part_of_its_anchor(self):
        self.write(
            "README.md",
            "## The `--demo` **flag** and [a link](https://example.com) ##\n\n[ok](#the---demo-flag-and-a-link)",
        )
        self.assertEqual(self.broken(), [])

    def test_repeated_headings_are_numbered(self):
        self.write("README.md", "## Added\n## Added\n## Added\n[a](#added) [b](#added-1) [c](#added-2) [d](#added-3)")
        self.assertEqual(self.broken(), ["#added-3"])

    def test_underlined_headings_and_html_headings_count(self):
        self.write("README.md", "Title here\n==========\n\nSecond one\n---\n\n<h2 align=\"center\">Third One</h2>\n")
        self.write("a.md", "[1](README.md#title-here) [2](README.md#second-one) [3](README.md#third-one) [4](README.md#fourth)")
        self.assertEqual(self.broken(), ["README.md#fourth"])

    def test_explicit_ids_and_names_count(self):
        self.write("README.md", '<a id="Install"></a>\n<a name="legacy"></a>\n<div id=\'usage\'></div>')
        self.write("a.md", "[1](README.md#install) [2](README.md#legacy) [3](README.md#usage) [4](README.md#other)")
        self.assertEqual(self.broken(), ["README.md#other"])

    def test_an_encoded_anchor_and_an_anchor_with_accents(self):
        self.write("README.md", "## Versión validada\n[a](#versión-validada) [b](#versi%C3%B3n-validada) [c](#VERSIÓN-validada)")
        self.assertEqual(self.broken(), [])

    def test_headings_inside_code_or_comments_do_not_count(self):
        self.write("README.md", "```\n## In code\n```\n<!-- ## In comment -->\n[a](#in-code) [b](#in-comment)")
        self.assertEqual(self.broken(), ["#in-code", "#in-comment"])

    def test_line_numbers_and_anchors_of_other_file_types_are_left_alone(self):
        self.write("README.md", "[a](airpilot.py#L10-L20) [b](ui/index.html#top) [c](README.md#L3) [d](docs/#x)")
        self.write("airpilot.py", "x")
        self.write("ui/index.html", "x")
        self.write("docs/x.md", "x")
        self.assertEqual(self.broken(), [])


class OwnAddresses(Case):
    def test_an_address_of_this_repository_is_followed(self):
        self.write(
            "README.md",
            f"[ok]({OWN}/blob/main/docs/Guide.md#setup) [gone]({OWN}/blob/main/docs/Gone.md) "
            f"[folder]({OWN}/tree/main/docs) [anchor]({OWN}/blob/main/docs/Guide.md#nothing)",
        )
        self.write("docs/Guide.md", "## Setup")
        self.assertEqual(self.broken(), [f"{OWN}/blob/main/docs/Gone.md", f"{OWN}/blob/main/docs/Guide.md#nothing"])

    def test_the_owner_and_name_compare_without_case(self):
        self.write("README.md", "[gone](https://github.com/frankiebot/airpilot-windows-10-11/blob/main/Gone.md)")
        self.assertEqual(len(self.broken()), 1)

    def test_other_branches_other_pages_and_other_repositories_are_not_checked(self):
        self.write(
            "README.md",
            f"[tag]({OWN}/blob/v0.3/Gone.md) [commit]({OWN}/blob/ce493d9/Gone.md) [issues]({OWN}/issues/new/choose) "
            f"[talk]({OWN}/discussions) [other](https://github.com/someone/else/blob/main/Gone.md) "
            "[near](https://github.com/FrankieBot/AirPilot-Windows-10-11-old/blob/main/Gone.md)",
        )
        checker = self.check()
        self.assertEqual(checker.findings, [])
        self.assertEqual(checker.links, 0)

    def test_the_default_branch_is_a_setting(self):
        self.write("README.md", f"[a]({OWN}/blob/trunk/Gone.md) [b]({OWN}/blob/main/Gone.md)")
        self.assertEqual(self.broken(branch="trunk"), [f"{OWN}/blob/trunk/Gone.md"])

    def test_without_a_repository_name_full_addresses_are_left_alone(self):
        self.write("README.md", f"[a]({OWN}/blob/main/Gone.md) [b](gone.md)")
        self.assertEqual(self.broken(repo=""), ["gone.md"])

    def test_a_bare_address_in_the_text_is_followed_once(self):
        self.write("README.md", f"See {OWN}/blob/main/Gone.md.\n[a]({OWN}/blob/main/Other.md)")
        self.assertEqual(self.broken(), [f"{OWN}/blob/main/Gone.md", f"{OWN}/blob/main/Other.md"])

    def test_issue_forms_are_read_for_addresses_of_this_repository(self):
        self.write(
            ".github/ISSUE_TEMPLATE/bug_report.yml",
            f"body:\n  - type: markdown\n    attributes:\n      value: Read [the policy]({OWN}/blob/main/SECURITY.md) "
            f"and [the plan]({OWN}/blob/main/ROADMAP.md). [relative](gone.md)\n",
        )
        self.write(".github/ISSUE_TEMPLATE/config.yml", f"contact_links:\n  - url: {OWN}/blob/main/COMMERCIAL.md\n")
        self.write(".github/workflows/tests.yml", f"# {OWN}/blob/main/Gone.md\n")
        self.write("SECURITY.md", "x")
        found = self.reasons()
        self.assertEqual(
            [(item[0], item[2]) for item in found],
            [
                (".github/ISSUE_TEMPLATE/bug_report.yml", f"{OWN}/blob/main/ROADMAP.md"),
                (".github/ISSUE_TEMPLATE/config.yml", f"{OWN}/blob/main/COMMERCIAL.md"),
            ],
        )


class HostileAndBrokenInput(Case):
    def test_a_file_that_is_not_text_does_not_stop_the_run(self):
        self.write("README.md", raw=b"\xff\xfe\x00[a](gone.md)\x00\n\x80\x81")
        self.write("empty.md", "")
        checker = self.check()
        self.assertEqual(checker.files, 2)
        self.assertEqual(len(checker.findings), 1)

    def test_a_file_that_is_too_large_is_named_and_not_read(self):
        self.write("big.md", raw=b"[a](gone.md)\n" + b"x" * links.MAX_BYTES)
        self.write("README.md", "[big](big.md#anything)")
        checker = self.check()
        self.assertEqual(checker.findings, [])
        self.assertTrue(any(note.startswith("big.md: larger than") for note in checker.skipped))
        code, text = self.run_main()
        self.assertEqual(code, 0)
        self.assertEqual(text.count("Not read: big.md"), 1)
        self.assertIn("1 file(s) not read", text)

    def test_a_linked_file_is_not_followed(self):
        outside = tempfile.NamedTemporaryFile("w", suffix=".md", delete=False, encoding="utf-8")
        outside.write("[a](gone.md)")
        outside.close()
        self.addCleanup(os.remove, outside.name)
        try:
            os.symlink(outside.name, os.path.join(self.root, "linked.md"))
        except (OSError, NotImplementedError):
            self.skipTest("this system does not allow creating links")
        checker = self.check()
        self.assertEqual(checker.findings, [])
        self.assertEqual(checker.skipped, ["linked.md: not a regular file"])

    def test_text_from_a_file_cannot_start_a_workflow_command(self):
        target = "gone.md%0A::error::x"
        self.write("README.md", f"[a]({target})\n[b](<bad\tname::set-output name=x::y.md>)")
        code, text = self.run_main(env={"GITHUB_ACTIONS": "true"})
        self.assertEqual(code, 1)
        commands = [line for line in text.splitlines() if line.startswith("::")]
        self.assertEqual(len(commands), 2)
        for line in commands:
            self.assertTrue(line.startswith("::error file=README.md,line="))
            self.assertEqual(line.count("::error"), 1 if "set-output" in line else 2)
        self.assertIn("gone.md%250A::error::x", commands[0])
        self.assertNotIn("\t", text)

    def test_a_file_name_cannot_start_a_workflow_command(self):
        try:
            self.write("::error title=x::y.md", "[a](gone.md)")
            self.write("::add-mask::docs/z.md", "[a](gone.md)")
        except OSError:
            self.skipTest("this system does not allow these file names")
        code, text = self.run_main(env={"GITHUB_ACTIONS": "true"})
        self.assertEqual(code, 1)
        commands = [line for line in text.splitlines() if line.lstrip().startswith("::")]
        self.assertEqual(len(commands), 2)
        for line in commands:
            self.assertTrue(line.startswith("::error file=%3A%3A"), line)

    def test_annotation_values_are_escaped(self):
        finding = links.Finding("docs/a,b:c.md", 7, "x%y\r\nz", "no such file or folder")
        line = links.annotation(finding)
        self.assertEqual(line.count("\n"), 0)
        self.assertIn("file=docs/a%2Cb%3Ac.md,line=7,", line)
        self.assertIn("x%25y??z", line)

    def test_a_very_long_destination_is_shortened_when_printed(self):
        self.write("README.md", "[a](" + "x" * 5000 + ".md)")
        _code, text = self.run_main()
        self.assertLess(max(len(line) for line in text.splitlines()), 400)

    def test_many_broken_links_are_counted_but_not_all_printed(self):
        self.write("README.md", "\n".join(f"[a](gone-{number}.md)" for number in range(links.MAX_REPORTED + 25)))
        code, text = self.run_main()
        self.assertEqual(code, 1)
        self.assertIn("... and 25 more.", text)
        self.assertIn(f"{links.MAX_REPORTED + 25} broken", text)

    def test_deep_dot_segments_and_odd_destinations_do_not_raise(self):
        self.write("README.md", "[a](./././docs/../README.md) [b](#) [c](?) [d](%) [e](%zz.md) [f](C:\\x.md) [g](../)")
        found = self.reasons()
        self.assertEqual(sorted(item[2] for item in found), ["%", "%zz.md", "../"])


class CommandLine(Case):
    def test_a_clean_repository_exits_zero_and_says_what_it_checked(self):
        self.write("README.md", "[a](docs/a.md) [b](https://example.com)")
        self.write("docs/a.md", "x")
        code, text = self.run_main("--repo", REPO)
        self.assertEqual(code, 0)
        self.assertIn("Checked 1 link(s) to the repository's own files in 2 file(s): 0 broken", text)
        self.assertIn("1 link(s) to other places were not checked", text)

    def test_a_broken_link_exits_one_without_annotations_outside_github(self):
        self.write("README.md", "[a](gone.md)")
        code, text = self.run_main()
        self.assertEqual(code, 1)
        self.assertIn("Broken link in README.md, line 1: gone.md -> no such file or folder", text)
        self.assertNotIn("::error", text)

    def test_an_empty_repository_exits_zero(self):
        code, text = self.run_main()
        self.assertEqual(code, 0)
        self.assertIn("in 0 file(s)", text)

    def test_a_missing_folder_or_bad_values_exit_two(self):
        out = io.StringIO()
        self.assertEqual(links.main(["--root", os.path.join(self.root, "nowhere")], out=out, env={}), 2)
        for arguments in (["--repo", "not a repository"], ["--repo", "a/b; rm -rf /"], ["--branch", "main; echo x"]):
            with self.subTest(arguments=arguments):
                code, text = self.run_main(*arguments)
                self.assertEqual(code, 2)
                self.assertNotIn("rm -rf", text)

    def test_the_repository_name_comes_from_the_environment_by_default(self):
        self.write("README.md", f"[a]({OWN}/blob/main/Gone.md)")
        code, _text = self.run_main(env={"GITHUB_REPOSITORY": REPO})
        self.assertEqual(code, 1)
        code, _text = self.run_main(env={})
        self.assertEqual(code, 0)


if __name__ == "__main__":
    unittest.main()
