# Quality gates

What can stop a merge or a release, and what only informs. The rule behind the split: a gate must be something
that always runs, always finishes and is almost never wrong. Everything else reports.

## Merge gates

`main` already refuses direct pushes and history rewrites. The "Require status checks to pass" rule is on with an
empty list. These are the checks to add, by the maintainer, **after** each has run successfully from `main`:

| Check | Source | Why it qualifies |
| --- | --- | --- |
| `suites (ubuntu-latest, 3.10)`, `suites (ubuntu-latest, 3.14)`, `suites (windows-latest, 3.10)`, `suites (windows-latest, 3.14)` | PR 1 | Runs on every pull request; 4 of 4 runs passed so far |
| `Semgrep (new findings)` | PR 2 | Runs on every pull request; looks only at what the change adds |
| `Dependency review` | PR 2 | Runs on every pull request; passing since the dependency graph was enabled |
| `Internal links` (optional) | This pull request | Runs on every pull request; no network, so no outside failure |

Copy the names from a finished pull request, not from this table: GitHub matches them exactly.

## Never required

| Check | Reason |
| --- | --- |
| `Workflow checks`, `Python correctness`, `Script tests` | Path filters. On a pull request that does not touch their files they never start, and a required check that never starts blocks the merge forever |
| `Suites with coverage`, `Health report` | Scheduled reports, not pull request checks |
| `Release suites`, `Release files`, `Draft release` | They belong to a release, not to a pull request |
| `CLA` | Not yet. First it must be seen working on a real pull request, including one from Dependabot |
| CodeQL through "Require code scanning results" | Possible later, once results exist on `main` and four weeks show no false alarm |

Still enforced where it matters: these checks fail visibly on the pull request that triggers them, and a red
check on a pull request is the maintainer's signal not to merge.

## No approval gate

The ruleset does not ask for an approving review, and it should stay that way: with one maintainer, a required
approval would lock the owner out of their own repository. Review by other people stays welcome, not required.

## Release gates

All must hold, or no draft is created. Each is checked by the workflow, not by memory:

1. The suites pass on Ubuntu and Windows Server at the release commit.
2. The version has the form `0.4`, `1.2.0` or `0.4-rc.1`.
3. `CHANGELOG.md` has a section for that version; its text becomes the release notes.
4. The zip contains every tracked file.
5. The SBOM is a valid SPDX document.
6. Every file matches `SHA256SUMS`, checked again in the job that publishes the draft.
7. No release or tag with that version exists.
8. A manual release was started from `main`.

Then the last gate, which no workflow can pass: the maintainer reads the draft and presses Publish.

## Report-only signals

| Signal | Where | Use |
| --- | --- | --- |
| Coverage, Python and JavaScript | Summary of the Monday `Weekly quality` run | Watch the direction. No minimum is set: a number chosen without a baseline rewards tests written for the number |
| Health status | Summary of the Monday `Repository health` run | RED fails the scheduled run so it is noticed; AMBER and GREEN pass |
| `Semgrep (full scan)`, CodeQL weekly | Security tab | Triage monthly |

### What makes the health report RED or AMBER

Fixed rules, the same every week:

| Rule | Status | Raised when |
| --- | --- | --- |
| R1 | RED | The latest run of a workflow on `main` failed or timed out |
| R2 | RED | A code scanning or Dependabot alert of high or critical severity is open, or any secret scanning alert is open |
| R3 | RED | A workflow the settings file expects to stay disabled is active |
| A1 | AMBER | A pull request has been open for more than 14 days |
| A2 | AMBER | A workflow passed fewer than 90 percent of its finished runs in the last 30 days, with at least five runs |
| A3 | AMBER | The project this repository follows has a newer release (only when an upstream is configured) |
| A4 | AMBER | GitHub switched a workflow off because the repository was inactive |
| A5 | AMBER | No rule protects `main` |
| A6 | AMBER | Push protection is off in a public repository |
| A7 | AMBER | The required-checks rule is on with no checks listed |

Branches with no commit for 60 days are listed for housekeeping and do not change the status. When the token
cannot read a list, the report says **ACCESS REQUIRED** for it instead of showing zero.

The day counts are set in `.github/repo-maintenance.json`; the script's defaults apply to anything not set
there.

## Changing a gate

Adding a gate: let the check run from `main` for at least a week, confirm it starts on every pull request, then
add it in the ruleset. Removing one: untick it in the ruleset; nothing else changes
([ROLLBACK.md](ROLLBACK.md)).
