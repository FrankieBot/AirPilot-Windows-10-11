#!/usr/bin/env python3
"""Check whether the contributors of a pull request accepted CLA.md.

Run by .github/workflows/cla.yml. It reads the pull request, its commits and
its comments through the GitHub API, works out who still has to accept the
contributor agreement, records each acceptance in a comment of its own and
sets the "CLA" commit status on the head commit.

It never checks out or runs code from the pull request, and it treats every
comment, title and name as data: the only text it copies into what it posts is
the account names GitHub reports.

Standard library only. Tests: test_cla_check.py in this folder.
"""

from __future__ import annotations

import http.client
import json
import os
import re
import ssl
import sys
import urllib.parse
from dataclasses import dataclass, field

# The sentence a contributor posts, alone, as a comment on the pull request.
# It names both documents: the project license and the contributor agreement.
# The workflow only starts for comments that contain "Contributor License
# Agreement", so keep those words in it (a test checks this).
PHRASE = (
    "I have read the AirPilot license and the Contributor License Agreement "
    "and I agree to their terms."
)
AGREEMENT_FILE = "CLA.md"
LICENSE_FILE = "LICENSE.md"
STATUS_CONTEXT = "CLA"

# The account that posts this workflow's comments.
BOT_LOGIN = "github-actions[bot]"

# AI coding agents whose GitHub account is an ordinary user account. An agent
# cannot accept an agreement, so the person who opens the pull request answers
# for what it wrote. Accounts GitHub marks as bots are exempt without a list.
AGENT_LOGINS = frozenset({"claude"})

MARK_ASK = "<!-- airpilot-cla:ask -->"
MARK_SIGNED = "<!-- airpilot-cla:signed:{login} -->"
_SIGNED_RE = re.compile(r"<!-- airpilot-cla:signed:([A-Za-z0-9-]{1,39}) -->")

API_VERSION = "2022-11-28"
MAX_PAGES = 30


def normalize(text: object) -> str:
    """Fold case and spacing so a pasted sentence still matches."""
    if not isinstance(text, str):
        return ""
    folded = " ".join(text.split()).strip("`\"'*_ ").casefold()
    return folded.rstrip(".").strip()


_PHRASE_KEY = normalize(PHRASE)


def is_acceptance(body: object) -> bool:
    """True when the whole comment is the acceptance sentence and nothing else."""
    return normalize(body) == _PHRASE_KEY


def _login(user: object) -> str:
    if isinstance(user, dict) and isinstance(user.get("login"), str):
        return user["login"]
    return ""


def _is_bot(user: object) -> bool:
    login = _login(user)
    kind = user.get("type") if isinstance(user, dict) else None
    return kind == "Bot" or login.endswith("[bot]")


def _exempt(user: object, owner: str) -> bool:
    login = _login(user).casefold()
    return _is_bot(user) or login == owner.casefold() or login in AGENT_LOGINS


@dataclass(frozen=True)
class Decision:
    """Who must accept the agreement on one pull request, and who has."""

    required: tuple[str, ...]
    accepted: dict[str, dict] = field(default_factory=dict)
    recorded: frozenset[str] = frozenset()
    unlinked: int = 0
    asked: bool = False

    @property
    def missing(self) -> tuple[str, ...]:
        done = set(self.accepted) | set(self.recorded)
        return tuple(name for name in self.required if name.casefold() not in done)

    @property
    def to_record(self) -> tuple[str, ...]:
        return tuple(
            name
            for name in self.required
            if name.casefold() in self.accepted and name.casefold() not in self.recorded
        )

    @property
    def state(self) -> str:
        return "pending" if self.missing else "success"

    @property
    def description(self) -> str:
        if not self.required:
            return "Not required for this pull request."
        if not self.missing:
            return "Every contributor accepted the agreement."
        count = len(self.missing)
        who = "contributor" if count == 1 else "contributors"
        return f"Waiting for {count} {who} to accept the agreement in a comment."


def decide(pull: dict, commits: list, comments: list, owner: str) -> Decision:
    """Work out the state of the agreement from what the API returned."""
    required: list[str] = []
    seen: set[str] = set()

    def need(user: object) -> None:
        login = _login(user)
        if login and not _exempt(user, owner) and login.casefold() not in seen:
            seen.add(login.casefold())
            required.append(login)

    need(pull.get("user"))
    unlinked = 0
    for commit in commits:
        author = commit.get("author") if isinstance(commit, dict) else None
        if _login(author):
            need(author)
        else:
            unlinked += 1

    accepted: dict[str, dict] = {}
    recorded: set[str] = set()
    asked = False
    for comment in comments:
        if not isinstance(comment, dict):
            continue
        user = comment.get("user")
        body = comment.get("body")
        if _login(user) == BOT_LOGIN:
            # Only this workflow's own comments count as records.
            if isinstance(body, str):
                asked = asked or MARK_ASK in body
                recorded.update(name.casefold() for name in _SIGNED_RE.findall(body))
            continue
        if _is_bot(user) or not is_acceptance(body):
            continue
        key = _login(user).casefold()
        if key and key not in accepted:
            accepted[key] = {
                "url": comment.get("html_url") or "",
                "at": comment.get("updated_at") or comment.get("created_at") or "",
            }

    return Decision(
        required=tuple(required),
        accepted=accepted,
        recorded=frozenset(recorded),
        unlinked=unlinked,
        asked=asked,
    )


def _base_file_url(repo: str, pull: dict, name: str) -> str:
    base = pull.get("base") if isinstance(pull.get("base"), dict) else {}
    ref = base.get("sha") or base.get("ref") or "main"
    return f"https://github.com/{repo}/blob/{ref}/{name}"


def agreement_url(repo: str, pull: dict) -> str:
    """Link to the agreement exactly as it was on the base branch."""
    return _base_file_url(repo, pull, AGREEMENT_FILE)


def license_url(repo: str, pull: dict) -> str:
    """Link to the license exactly as it was on the base branch."""
    return _base_file_url(repo, pull, LICENSE_FILE)


def ask_body(repo: str, pull: dict, decision: Decision) -> str:
    link = agreement_url(repo, pull)
    terms = license_url(repo, pull)
    waiting = ", ".join(f"@{name}" for name in decision.missing)
    return "\n".join(
        [
            MARK_ASK,
            "Thank you for the pull request, and welcome.",
            "",
            "Before it can be merged, AirPilot asks each contributor to accept the "
            f"terms of the [license]({terms}) and the "
            f"[Contributor License Agreement]({link}). In short: you keep the "
            "copyright and the credit for your work, and you allow 3AiS Co. to use it "
            "and to license it to others, including under commercial terms. Please read "
            "both texts. The summary is not the agreement.",
            "",
            "To accept, post a comment on this pull request with this sentence and "
            "nothing else:",
            "",
            "```",
            PHRASE,
            "```",
            "",
            f"Waiting for: {waiting}",
            "",
            "*Español: gracias por tu aporte. Antes de fusionarlo, cada colaborador "
            "acepta los términos de la licencia y del convenio de colaboración "
            "enlazados arriba. Conservas la autoría y el crédito de tu trabajo. Para "
            "aceptarlos, publica un comentario que contenga solo la oración en inglés "
            "de arriba.*",
        ]
    )


def record_body(repo: str, pull: dict, login: str, proof: dict) -> str:
    link = agreement_url(repo, pull)
    where = proof.get("url") or "a comment on this pull request"
    when = proof.get("at") or "time not reported"
    return "\n".join(
        [
            MARK_SIGNED.format(login=login),
            f"Thank you, @{login}. Your acceptance of the license terms and of the "
            f"[Contributor License Agreement]({link}) is recorded for this pull request.",
            "",
            f"- Accepted in: {where}",
            f"- When: {when}",
            f"- Agreement text accepted: {link}",
            f"- License text accepted: {license_url(repo, pull)}",
            "",
            "*Español: gracias. Tu aceptación de los términos de la licencia y del "
            "convenio de colaboración quedó registrada para este pull request.*",
        ]
    )


class ApiError(Exception):
    """GitHub answered a request with something other than success."""

    def __init__(self, status: int, path: str):
        super().__init__(f"GitHub answered {status} for {path}")
        self.status = status
        self.path = path


class GitHub:
    """The few GitHub REST calls this script needs.

    It speaks HTTPS only and does not follow redirects, so the token is sent
    to the one host named when the client is made and nowhere else.
    """

    def __init__(self, repo: str, token: str, api_url: str = "https://api.github.com"):
        if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo):
            raise ValueError("unexpected repository name")
        address = urllib.parse.urlsplit(api_url)
        if address.scheme != "https" or not address.hostname or address.username or address.query:
            raise ValueError("the API address must be a plain https address")
        self.repo = repo
        self._token = token
        self._host = address.hostname
        self._port = address.port
        self._prefix = address.path.rstrip("/")

    def _call(self, method: str, path: str, payload: dict | None = None):
        target = f"{self._prefix}/repos/{self.repo}/{path}"
        body = json.dumps(payload).encode() if payload is not None else None
        headers = {
            "Accept": "application/vnd.github+json",
            "Authorization": f"Bearer {self._token}",
            "X-GitHub-Api-Version": API_VERSION,
            "User-Agent": "airpilot-cla-check",
        }
        if body is not None:
            headers["Content-Type"] = "application/json"
        # The audit rule asks for certificate checks on every Python version:
        # the explicit default context verifies the certificate and the host name.
        # nosemgrep: python.lang.security.audit.httpsconnection-detected.httpsconnection-detected
        connection = http.client.HTTPSConnection(
            self._host, self._port, timeout=30, context=ssl.create_default_context()
        )
        try:
            connection.request(method, target, body=body, headers=headers)
            response = connection.getresponse()
            raw = response.read()
            status = response.status
        finally:
            connection.close()
        if not 200 <= status < 300:
            raise ApiError(status, target)
        return json.loads(raw.decode() or "null")

    def get(self, path: str):
        return self._call("GET", path)

    def get_all(self, path: str) -> list:
        items: list = []
        for page in range(1, MAX_PAGES + 1):
            batch = self._call("GET", f"{path}?per_page=100&page={page}")
            if not isinstance(batch, list):
                raise ValueError("expected a list from the API")
            items.extend(batch)
            if len(batch) < 100:
                break
        return items

    def post(self, path: str, payload: dict):
        return self._call("POST", path, payload)


def current_status(client, sha: str) -> tuple[str, str] | None:
    """The newest "CLA" status on a commit, if there is one."""
    combined = client.get(f"commits/{sha}/status")
    statuses = combined.get("statuses") if isinstance(combined, dict) else None
    for status in statuses or []:
        if isinstance(status, dict) and str(status.get("context", "")).casefold() == STATUS_CONTEXT.casefold():
            return str(status.get("state", "")), str(status.get("description") or "")
    return None


def run(client, repo: str, number: int, out=print) -> Decision:
    """Read one pull request, post what is missing and set its status."""
    pull = client.get(f"pulls/{number}")
    if not isinstance(pull, dict):
        raise ValueError("the pull request could not be read")
    commits = client.get_all(f"pulls/{number}/commits")
    comments = client.get_all(f"issues/{number}/comments")
    owner = repo.split("/", 1)[0]
    decision = decide(pull, commits, comments, owner)

    for login in decision.to_record:
        proof = decision.accepted[login.casefold()]
        client.post(f"issues/{number}/comments", {"body": record_body(repo, pull, login, proof)})
        out(f"Recorded the acceptance of {login}.")

    if decision.missing and not decision.asked and pull.get("state") == "open":
        client.post(f"issues/{number}/comments", {"body": ask_body(repo, pull, decision)})
        out("Asked for the agreement in a comment.")

    head = pull.get("head") if isinstance(pull.get("head"), dict) else {}
    sha = head.get("sha")
    if isinstance(sha, str) and re.fullmatch(r"[0-9a-f]{40}", sha):
        wanted = (decision.state, decision.description)
        if current_status(client, sha) != wanted:
            client.post(
                f"statuses/{sha}",
                {
                    "state": decision.state,
                    "description": decision.description,
                    "context": STATUS_CONTEXT,
                    "target_url": agreement_url(repo, pull),
                },
            )
        out(f"Status {STATUS_CONTEXT}: {decision.state}. {decision.description}")
    else:
        out("The pull request has no head commit to mark.")

    if decision.unlinked:
        out(
            f"{decision.unlinked} commit(s) are not linked to a GitHub account. "
            "The person who opened the pull request answers for them."
        )
    return decision


def main() -> int:
    repo = os.environ.get("GITHUB_REPOSITORY", "")
    token = os.environ.get("GH_TOKEN", "")
    raw_number = os.environ.get("PR_NUMBER", "")
    if not token:
        print("GH_TOKEN is not set.", file=sys.stderr)
        return 2
    if not raw_number.isdigit():
        print("PR_NUMBER must be a pull request number.", file=sys.stderr)
        return 2
    try:
        client = GitHub(repo, token, os.environ.get("GITHUB_API_URL", "https://api.github.com"))
        run(client, repo, int(raw_number))
    except ApiError as error:
        print(f"{error}.", file=sys.stderr)
        return 1
    except (OSError, http.client.HTTPException, ValueError) as error:
        print(f"The check could not finish: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
