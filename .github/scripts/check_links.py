#!/usr/bin/env python3
"""Check that links between the repository's own files still resolve.

Run by .github/workflows/links.yml. It reads the Markdown files of the
repository, and the issue forms, and reports every link that points to a file
or a heading that is not there: a renamed document, a deleted script, a
heading that was reworded, a path that differs only in upper and lower case.

It also follows links written as full addresses to this repository's own
default branch (https://github.com/OWNER/NAME/blob/main/...), because that is
how issue forms and templates have to link to a file.

What it does not do: it never uses the network, so links to other sites are
not checked, and it cannot tell whether a GitHub page such as Discussions is
turned on. It never runs or imports anything it reads, and it treats every
file as data: nothing from a file reaches a shell, and what it prints for
GitHub's annotations is escaped.

Standard library only. Tests: test_check_links.py in this folder.
"""

from __future__ import annotations

import argparse
import os
import re
import sys
import unicodedata
import urllib.parse
from dataclasses import dataclass

MARKDOWN_SUFFIXES = (".md", ".markdown")
# Issue forms are YAML with Markdown inside. Only full addresses work there.
FORM_FOLDER = ".github/ISSUE_TEMPLATE"
FORM_SUFFIXES = (".yml", ".yaml")

# Folders that never hold the project's own documents. The names match what
# .gitignore keeps out of Git.
SKIP_FOLDERS = frozenset(
    {".git", "node_modules", "vendor", ".venv", "__pycache__", "models", "captures", "private"}
)

MAX_FILES = 5000
MAX_BYTES = 2 * 1024 * 1024
MAX_REPORTED = 200
MAX_SHOWN = 200

_SCHEME_RE = re.compile(r"^[A-Za-z][A-Za-z0-9+.-]*:")
_FENCE_RE = re.compile(r"^ {0,3}(`{3,}|~{3,})")
_CODE_SPAN_RE = re.compile(r"(`+)(?!`)(.+?)(?<!`)\1(?!`)")
_REFERENCE_RE = re.compile(r"^ {0,3}\[[^\]]+\]:\s*(<[^>]*>|\S+)")
_ATTRIBUTE_RE = re.compile(r"""\b(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')""", re.IGNORECASE)
_ANCHOR_ATTRIBUTE_RE = re.compile(r"""\b(?:id|name)\s*=\s*(?:"([^"]*)"|'([^']*)')""", re.IGNORECASE)
_ATX_RE = re.compile(r"^ {0,3}(?:> ?)*(#{1,6})[ \t]+(.*?)[ \t]*$")
_HTML_HEADING_RE = re.compile(r"<h[1-6]\b[^>]*>(.*?)</h[1-6]\s*>", re.IGNORECASE)
_ESCAPE_RE = re.compile(r"\\([!-/:-@\[-`{-~])")
_ATX_CLOSING_RE = re.compile(r"[ \t]+#+$")
_SETEXT_RE = re.compile(r"^ {0,3}(=+|-+)[ \t]*$")
_LINE_ANCHOR_RE = re.compile(r"^L\d+(?:C\d+)?(?:-L\d+(?:C\d+)?)?$")
_TAG_RE = re.compile(r"<[^>]*>")
_IMAGE_RE = re.compile(r"!\[([^\]]*)\]\([^)]*\)")
_LINK_TEXT_RE = re.compile(r"\[([^\]]*)\](?:\([^)]*\)|\[[^\]]*\])")
_REPO_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9._-]{1,100}$")
_BRANCH_RE = re.compile(r"^[A-Za-z0-9._/-]{1,100}$")


@dataclass(frozen=True)
class Finding:
    """One link that does not resolve."""

    path: str
    line: int
    target: str
    reason: str

    def text(self) -> str:
        # The line starts with fixed words, never with a file's own name: a
        # line that starts with "::" is a command to GitHub's runner.
        return f"Broken link in {shown(self.path)}, line {self.line}: {shown(self.target)} -> {self.reason}"


def shown(value: str) -> str:
    """A value from a file, made safe to print on one line."""
    flat = "".join(ch if ch.isprintable() else "?" for ch in value)
    return flat if len(flat) <= MAX_SHOWN else flat[: MAX_SHOWN - 3] + "..."


def github_slug(heading: str) -> str:
    """The anchor GitHub gives a heading: lower case, punctuation dropped,
    spaces turned into hyphens. Letters with accents and other scripts stay."""
    kept = []
    for ch in heading.strip().lower():
        category = unicodedata.category(ch)
        if ch in "- " or category[0] in "LM" or category in ("Nd", "Nl", "Pc"):
            kept.append(ch)
    return "".join(kept).replace(" ", "-")


def heading_text(raw: str) -> str:
    """The words of a heading as a reader sees them."""
    text = _IMAGE_RE.sub(r"\1", raw)
    text = _LINK_TEXT_RE.sub(r"\1", text)
    text = _TAG_RE.sub("", text)
    return text.replace("`", "").replace("*", "")


def visible_lines(text: str):
    """Yield (number, line, in_code) with HTML comments blanked out.

    Lines inside a fenced code block are yielded with in_code True, so the
    caller can skip them; code spans are left for the caller to blank.
    """
    fence = ""
    in_comment = False
    for number, line in enumerate(text.splitlines(), start=1):
        if fence:
            closing = _FENCE_RE.match(line)
            if closing and closing.group(1)[0] == fence[0] and len(closing.group(1)) >= len(fence):
                if not line.strip().strip(fence[0]):
                    fence = ""
            yield number, line, True
            continue
        cleaned = []
        rest = line
        while rest:
            if in_comment:
                end = rest.find("-->")
                if end < 0:
                    rest = ""
                    break
                rest = rest[end + 3 :]
                in_comment = False
                continue
            start = rest.find("<!--")
            if start < 0:
                cleaned.append(rest)
                break
            cleaned.append(rest[:start])
            rest = rest[start + 4 :]
            in_comment = True
        line = "".join(cleaned)
        opening = _FENCE_RE.match(line)
        if opening and not (opening.group(1)[0] == "`" and "`" in line[opening.end() :]):
            fence = opening.group(1)
            yield number, line, True
            continue
        yield number, line, False


def blank_code_spans(line: str) -> str:
    return _CODE_SPAN_RE.sub(lambda found: " " * len(found.group(0)), line)


def inline_targets(line: str) -> list[str]:
    """Destinations of [text](destination) and ![alt](destination) on a line."""
    targets = []
    position = 0
    while True:
        start = line.find("](", position)
        if start < 0:
            return targets
        index = start + 2
        while index < len(line) and line[index] in " \t":
            index += 1
        if index < len(line) and line[index] == "<":
            end = line.find(">", index + 1)
            if end < 0:
                position = start + 2
                continue
            targets.append(line[index + 1 : end])
            position = end + 1
            continue
        depth = 0
        begin = index
        while index < len(line):
            ch = line[index]
            if ch == "\\" and index + 1 < len(line):
                index += 2
                continue
            if ch in " \t":
                break
            if ch == "(":
                depth += 1
            elif ch == ")":
                if depth == 0:
                    break
                depth -= 1
            index += 1
        if index > begin:
            targets.append(_ESCAPE_RE.sub(r"\1", line[begin:index]))
        position = max(index, start + 2)


def anchors_of(text: str) -> set[str]:
    """Every anchor a Markdown document offers: its headings, as GitHub names
    them, and the id and name attributes written in its HTML."""
    anchors: set[str] = set()
    seen: dict[str, int] = {}

    def add_heading(raw: str) -> None:
        for words in {heading_text(raw), heading_text(raw).replace("_", "")}:
            slug = github_slug(words)
            count = seen.get(slug, 0)
            seen[slug] = count + 1
            anchors.add(slug if count == 0 else f"{slug}-{count}")

    previous = ""
    for _number, line, in_code in visible_lines(text):
        if in_code:
            previous = ""
            continue
        for found in _ANCHOR_ATTRIBUTE_RE.finditer(line):
            anchors.add((found.group(1) or found.group(2) or "").lower())
        for found in _HTML_HEADING_RE.finditer(line):
            add_heading(found.group(1))
        atx = _ATX_RE.match(line)
        if atx:
            add_heading(_ATX_CLOSING_RE.sub("", atx.group(2)))
            previous = ""
            continue
        if previous.strip() and _SETEXT_RE.match(line):
            add_heading(previous.strip())
            previous = ""
            continue
        previous = line
    anchors.discard("")
    return anchors


class Checker:
    """Reads one repository folder and collects the links that do not resolve."""

    def __init__(self, root: str, repo: str = "", branch: str = "main") -> None:
        self.root = os.path.realpath(root)
        self.repo = repo.casefold()
        self.branch = branch
        self.findings: list[Finding] = []
        self.skipped: list[str] = []
        self.files = 0
        self.links = 0
        self.external = 0
        self._listings: dict[str, frozenset[str]] = {}
        self._anchors: dict[str, set[str] | None] = {}
        self._own_url = None
        if self.repo:
            self._own_url = re.compile(
                r"https?://(?:www\.)?github\.com/" + re.escape(self.repo) + r"/(?:blob|tree|raw)/([^\s\"'<>)\]]+)",
                re.IGNORECASE,
            )

    # Reading files -------------------------------------------------------

    def _read(self, relative: str) -> str | None:
        """A file's text, or None when it is not read (and why is recorded)."""
        full = os.path.join(self.root, relative)
        try:
            if os.path.islink(full) or not os.path.isfile(full):
                self.skipped.append(f"{relative}: not a regular file")
                return None
            if os.path.getsize(full) > MAX_BYTES:
                self.skipped.append(f"{relative}: larger than {MAX_BYTES} bytes")
                return None
            with open(full, "rb") as handle:
                return handle.read(MAX_BYTES + 1).decode("utf-8", errors="replace")
        except OSError as error:
            self.skipped.append(f"{relative}: {error.__class__.__name__}")
            return None

    def _documents(self) -> list[str]:
        found = []
        for folder, names, files in os.walk(self.root, followlinks=False):
            names[:] = sorted(name for name in names if name not in SKIP_FOLDERS)
            inside = os.path.relpath(folder, self.root).replace(os.sep, "/")
            inside = "" if inside == "." else inside
            for name in sorted(files):
                relative = f"{inside}/{name}" if inside else name
                lower = name.lower()
                is_form = inside == FORM_FOLDER and lower.endswith(FORM_SUFFIXES)
                if lower.endswith(MARKDOWN_SUFFIXES) or is_form:
                    found.append(relative)
        return found

    # Looking a target up -------------------------------------------------

    def _names(self, folder: str) -> frozenset[str]:
        if folder not in self._listings:
            try:
                self._listings[folder] = frozenset(os.listdir(os.path.join(self.root, folder)))
            except OSError:
                self._listings[folder] = frozenset()
        return self._listings[folder]

    def _locate(self, parts: list[str]) -> str:
        """An empty string when the path exists with exactly this spelling,
        otherwise the reason it does not."""
        folder = ""
        for part in parts:
            names = self._names(folder)
            if part not in names:
                close = sorted(name for name in names if name.casefold() == part.casefold())
                if close:
                    return f"no such file: the name is spelled {close[0]!r} (upper and lower case matter)"
                return "no such file or folder"
            folder = f"{folder}/{part}" if folder else part
        return ""

    def _anchors_for(self, relative: str) -> set[str] | None:
        if relative not in self._anchors:
            text = self._read(relative)
            self._anchors[relative] = None if text is None else anchors_of(text)
        return self._anchors[relative]

    def _check_path(self, source: str, line: int, target: str, path: str, fragment: str, base: str) -> None:
        path = urllib.parse.unquote(path.split("?", 1)[0])
        if "\\" in path:
            self._report(source, line, target, "uses a backslash; links need forward slashes")
            return
        if path.startswith("/"):
            base = ""
        parts: list[str] = [piece for piece in base.split("/") if piece]
        for piece in path.split("/"):
            if piece in ("", "."):
                continue
            if piece == "..":
                if not parts:
                    self._report(source, line, target, "points outside the repository")
                    return
                parts.pop()
                continue
            parts.append(piece)
        relative = "/".join(parts)
        problem = self._locate(parts)
        if problem:
            self._report(source, line, target, problem)
            return
        if relative:
            self._check_fragment(source, line, target, relative, fragment)

    def _check_fragment(self, source: str, line: int, target: str, relative: str, fragment: str) -> None:
        fragment = urllib.parse.unquote(fragment)
        if not fragment or _LINE_ANCHOR_RE.match(fragment):
            return
        if not relative.lower().endswith(MARKDOWN_SUFFIXES):
            return
        if os.path.isdir(os.path.join(self.root, relative)):
            return
        anchors = self._anchors_for(relative)
        if anchors is None:
            return
        if fragment.lower() not in anchors:
            self._report(source, line, target, f"no heading or anchor named #{shown(fragment)} in {relative}")

    def _check(self, source: str, line: int, raw: str, own_only: bool = False) -> None:
        target = raw.strip()
        if not target:
            return
        folder = source.rsplit("/", 1)[0] if "/" in source else ""
        if self._own_url:
            own = self._own_url.match(target)
            if own:
                rest = own.group(1)
                ref, _slash, path = rest.partition("/")
                if ref != self.branch:
                    self.external += 1
                    return
                self.links += 1
                path, _hash, fragment = path.partition("#")
                self._check_path(source, line, target, "/" + path, fragment, "")
                return
        if own_only or _SCHEME_RE.match(target) or target.startswith("//"):
            self.external += 1
            return
        self.links += 1
        path, _hash, fragment = target.partition("#")
        if not path.split("?", 1)[0]:
            self._check_fragment(source, line, target, source, fragment)
            return
        self._check_path(source, line, target, path, fragment, folder)

    def _report(self, source: str, line: int, target: str, reason: str) -> None:
        self.findings.append(Finding(source, line, target, reason))

    # Going through the documents ----------------------------------------

    def _scan_markdown(self, relative: str, text: str) -> None:
        for number, line, in_code in visible_lines(text):
            if in_code:
                continue
            line = blank_code_spans(line)
            targets = inline_targets(line)
            reference = _REFERENCE_RE.match(line)
            if reference:
                targets.append(reference.group(1).strip("<>"))
            for found in _ATTRIBUTE_RE.finditer(line):
                targets.append(found.group(1) or found.group(2) or "")
            for target in targets:
                self._check(relative, number, target)
            if self._own_url:
                # A bare address in the text, not written as a link.
                known = {target.strip() for target in targets}
                for found in self._own_url.finditer(line):
                    address = found.group(0).rstrip(".,;:")
                    if not any(item.startswith(address) for item in known):
                        self._check(relative, number, address, own_only=True)

    def _scan_form(self, relative: str, text: str) -> None:
        if not self._own_url:
            return
        for number, line in enumerate(text.splitlines(), start=1):
            for found in self._own_url.finditer(line):
                self._check(relative, number, found.group(0).rstrip(".,;:"), own_only=True)

    def run(self) -> list[Finding]:
        documents = self._documents()
        if len(documents) > MAX_FILES:
            self.skipped.append(f"{len(documents) - MAX_FILES} file(s) beyond the first {MAX_FILES}")
            documents = documents[:MAX_FILES]
        for relative in documents:
            text = self._read(relative)
            if text is None:
                continue
            self.files += 1
            if relative.lower().endswith(MARKDOWN_SUFFIXES):
                self._anchors.setdefault(relative, anchors_of(text))
                self._scan_markdown(relative, text)
            else:
                self._scan_form(relative, text)
        return self.findings


def escape_message(value: str) -> str:
    """Escape text for a GitHub workflow command, so a file cannot start one."""
    return value.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")


def escape_property(value: str) -> str:
    return escape_message(value).replace(":", "%3A").replace(",", "%2C")


def annotation(finding: Finding) -> str:
    return (
        f"::error file={escape_property(finding.path)},line={finding.line},"
        f"title=Broken link::{escape_message(shown(finding.target))} -> {escape_message(finding.reason)}"
    )


def main(argv: list[str] | None = None, out=None, env=None) -> int:
    out = out or sys.stdout
    env = os.environ if env is None else env
    parser = argparse.ArgumentParser(description="Check links between the repository's own files.")
    parser.add_argument("--root", default=".", help="repository folder (default: current folder)")
    parser.add_argument("--repo", default=env.get("GITHUB_REPOSITORY", ""), help="OWNER/NAME, to follow full addresses")
    parser.add_argument("--branch", default="main", help="default branch those addresses name (default: main)")
    try:
        options = parser.parse_args(argv)
    except SystemExit as stop:
        return stop.code if isinstance(stop.code, int) else 2
    if not os.path.isdir(options.root):
        print(f"Not a folder: {shown(options.root)}", file=out)
        return 2
    if options.repo and not _REPO_RE.match(options.repo):
        print("The --repo value is not an OWNER/NAME pair.", file=out)
        return 2
    if not _BRANCH_RE.match(options.branch):
        print("The --branch value is not a branch name.", file=out)
        return 2

    checker = Checker(options.root, options.repo, options.branch)
    findings = checker.run()
    annotate = env.get("GITHUB_ACTIONS") == "true"
    for finding in findings[:MAX_REPORTED]:
        print(finding.text(), file=out)
        if annotate:
            print(annotation(finding), file=out)
    if len(findings) > MAX_REPORTED:
        print(f"... and {len(findings) - MAX_REPORTED} more.", file=out)
    skipped = list(dict.fromkeys(checker.skipped))
    for note in skipped:
        print(f"Not read: {shown(note)}", file=out)
    print(
        f"Checked {checker.links} link(s) to the repository's own files in {checker.files} file(s): "
        f"{len(findings)} broken, {len(skipped)} file(s) not read. "
        f"{checker.external} link(s) to other places were not checked.",
        file=out,
    )
    return 1 if findings else 0


if __name__ == "__main__":
    sys.exit(main())
