# Automation architecture

How the repository's automation fits together once the pending pull requests are on `main`. Where each piece is
today is in [AUDIT.md](AUDIT.md); who owns which job is in [CAPABILITY-MATRIX.md](CAPABILITY-MATRIX.md).

## Flow

```mermaid
flowchart LR
    PR["Pull request opened or updated"]
    CM["Comment on a pull request"]
    PM["Push to main, or the weekly schedule"]

    RO["Read-only checks: may run the pull request's code<br/>Tests · Semgrep new findings · Dependency review<br/>Script tests · Links · Workflow checks · Python correctness · CodeQL"]
    CLA["CLA bot: writes one comment and one status<br/>never runs the pull request's code"]
    MN["On main<br/>Tests · Links · Semgrep full scan with SARIF upload<br/>CodeQL · Dependabot<br/>Mondays: health report · coverage report"]
    RS["Ruleset on main"]
    M["The maintainer merges (squash)"]
    TG["The maintainer starts a release: Run workflow on main with a version, or a version tag"]
    RL["Release (draft): suites, files, SBOM, checksums, provenance"]
    MP["The maintainer publishes or deletes the draft"]

    PR --> RO
    PR --> CLA
    CM --> CLA
    PM --> MN
    RO --> RS
    CLA -.-> RS
    RS --> M
    TG --> RL
    RL --> MP
```

Nothing merges, closes, labels or publishes a release automatically. The last step is always the maintainer. The dotted
line is the `CLA` status: it informs today and gates a merge only if it is later made a required check.

GitHub's own services need no file in the repository: CodeQL default setup, secret scanning and push protection,
Dependabot, and the ruleset.

## Workflows

| Workflow (file) | Arrives with | Starts on | Code it runs | Token | Median time |
| --- | --- | --- | --- | --- | --- |
| Tests (`tests.yml`) | PR 1 | Pull request, push to `main`, manual | The pull request's | `contents: read` | 75 s |
| Semgrep, new findings (`semgrep.yml`) | PR 2 | Pull request | Semgrep reads the pull request; it does not run it | `contents: read` | 30 s |
| Semgrep, full scan (`semgrep.yml`) | PR 2 | Push to `main`, Mondays, manual | Semgrep reads `main` | `contents: read`, `security-events: write` | Never run yet |
| Dependency review (`dependency-review.yml`) | PR 2 | Pull request | None of the repository's | `contents: read` | 14 s |
| Repository scripts (`repo-scripts.yml`) | PR 2 | Pull request or push to `main` that touches `.github/scripts/**` | The pull request's script tests | `contents: read` | 10 s |
| CLA (`cla.yml`) | PR 2 | `pull_request_target`, `issue_comment` | **Only `.github/scripts` from the default branch** | `contents: read`, `pull-requests: write`, `statuses: write` | Never run yet |
| Links (`links.yml`) | This PR | Pull request, push to `main`, manual | `check_links.py` | `contents: read` | 8 s (1 run) |
| Workflow lint (`workflow-lint.yml`), job `Workflow checks` | This PR | Pull request or push to `main` that touches `.github/workflows/**` or the files that configure the check, manual | `workflow_policy.py`, then actionlint and zizmor (two downloaded programs, each checked by hash) | `contents: read` | In the pull request |
| Python lint (`python-lint.yml`), job `Python correctness` | This PR | Pull request or push to `main` that touches a `.py` file, manual | Ruff reads the files; it does not run them | `contents: read` | In the pull request |
| Repository health (`repo-health.yml`), job `Health report` | This PR | Mondays 10:47 UTC, manual, and a pull request that changes its files | `repo_health.py`, which only reads the GitHub API | Read-only: `contents`, `actions`, `issues`, `pull-requests`, `security-events` | In the pull request |
| Weekly quality (`quality-weekly.yml`) | This PR | Mondays 10:17 UTC, manual, and a pull request that changes its files | Both product suites, with coverage, on Windows Server and Ubuntu | `contents: read` | In the pull request |
| Release (draft) (`release.yml`) | This PR | **Run workflow** on `main` with a version, or a pushed tag such as `v0.4`. A manual run without a version, or a pull request that changes the file: a rehearsal that creates nothing | Both product suites; packaging commands | `contents: read`. The last job, for a real release only: `contents: write`, `id-token: write`, `attestations: write` | Rehearsal in the pull request; the job that creates the draft has never run |

Times are medians of the runs recorded on 17 December 2026. "In the pull request" means the first runs are
recorded in this pull request's description. Every workflow sets a timeout and a concurrency group that cancels
the superseded run of the same pull request; the release workflow never cancels a run in progress.

## Trust boundaries

```mermaid
flowchart TB
    U["Outside contributor's pull request: code, title, comments = untrusted data"]
    U -->|"pull_request event"| A["Read-only token, no secrets: the code may run"]
    U -->|"pull_request_target and issue_comment"| B["Write token: the code is never checked out or run"]
    B --> C["Script loaded from the default branch reads names and comment text as data"]
    A --> D["Result: a check, pass or fail"]
    C --> E["Result: one comment, one status"]
    D & E --> F["Decision: the maintainer"]
```

1. **Untrusted code runs only with a read-only token and no secrets.** That is the `pull_request` event; every
   test, scan and lint job is there.
2. **A job with a write permission never checks out or runs pull request code.** There are two: the CLA bot
   (comments and a status) and Semgrep's full scan (SARIF upload, from `main` only).
3. **No secret is stored.** No workflow uses one; the only token is the one GitHub issues for each run.
4. **Text from a contributor is data.** It reaches scripts through environment variables or files, never
   spliced into a shell line, and what a script prints back is escaped (see the annotation tests in
   `.github/scripts/test_check_links.py`).
5. **No automation decides.** No workflow can merge, approve, close, change settings or publish. A comment,
   an issue body or an AI finding cannot authorize anything.
6. **No self-hosted runner.** Everything runs on GitHub's hosted runners, free for a public repository. A
   contributor's code never runs on the maintainer's computer.
7. **Product safeguards are untouched.** No workflow captures a screen, opens a microphone or camera, controls a
   desktop, downloads a model or signs in to an account. The product tests stay simulated.

## Third-party pieces and their pins

| Piece | Pin | Used by |
| --- | --- | --- |
| `actions/checkout` | `3d3c42e5aac5ba805825da76410c181273ba90b1` (v7.0.1) | Every workflow |
| `actions/setup-python` | `6d4fd22b20465ccc0f7354476588e8df7c9ca0e0` (v7.1.0) | Tests, Workflow lint, Python lint, Weekly quality, Release |
| `actions/setup-node` | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` (v7.2.0) | Tests, Weekly quality, Release |
| `actions/dependency-review-action` | `bbc44d14a204704ccc493733616cd1e93a0321ec` (v5.0.1) | Dependency review |
| `github/codeql-action/upload-sarif` | `536ab0cf61cdc964bbc218ac93b5274e7c297b2c` (v4.39.7) | Semgrep full scan |
| Semgrep CE | `semgrep==1.189.0` in `.github/semgrep/requirements.txt` | Semgrep |
| actionlint | Release 1.7.12, SHA-256 `8aca8db9…49a3d8` checked before use | Workflow lint |
| `actions/upload-artifact` | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` (v7.0.2) | Repository health, Release |
| `actions/download-artifact` | `9000827ccba6bdab643e8b6fd33ac0654aef8333` (v8.0.2) | Release |
| `actions/attest-build-provenance` | `4d101475d8b20a2381f78447822ac1eab6504dd8` (v4.2.2) | Release, for a real release only |
| zizmor | `zizmor==1.33.1` with its SHA-256, in `.github/lint/requirements.txt` | Workflow lint |
| Ruff | `ruff==0.17.8` with its SHA-256, in `.github/lint/requirements.txt` | Python lint |
| Coverage.py | `coverage==7.18.0` with its SHA-256, in `.github/quality/requirements.txt` | Weekly quality |

Dependabot (PR 2) proposes updates for the actions and for Semgrep. It does not see the actionlint pin, which is
a download inside a step: update it by hand ([MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md)). zizmor, Ruff and
Coverage.py are installed with `pip --require-hashes`, so a file that differs from the pinned one stops the job.
Dependabot will propose their updates once `dependabot.yml` (PR 2) gains two `pip` entries, for `/.github/lint`
and `/.github/quality`; until then they are updated by hand. The link checker, the policy gate and the health
report have no dependency.

## Rules for any new workflow

Most of these are enforced by the `Workflow checks` job, so a change that breaks one cannot pass. The policy gate
(`.github/scripts/workflow_policy.py`) covers the token, the pins, `persist-credentials`, `pull_request_target`,
time limits, concurrency and self-hosted runners; zizmor covers event values inside `run:`. Rule by rule:
[SECURITY-BASELINE.md](SECURITY-BASELINE.md). An exception is one entry in `.github/repo-maintenance.json` with a
written reason.

- `permissions: {}` at the top; each job asks for the least it needs. A write permission needs a written reason.
- Third-party actions pinned to a full commit SHA, with the version in a comment. Downloads checked by hash.
- `persist-credentials: false` on checkout.
- Never `pull_request_target` together with a checkout of the pull request.
- Values from an event go into `env:`, never into `${{ }}` inside `run:`.
- A timeout and a concurrency group.
- One responsibility per workflow, and a row in [CAPABILITY-MATRIX.md](CAPABILITY-MATRIX.md) before it is added.
- A workflow with a `paths:` filter is never made a required check: when it does not start, the pull request
  would wait for it forever.
- A custom script has tests in `.github/scripts/`, uses the standard library, and is run from the default
  branch when its job can write.
