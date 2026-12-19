# Implementation plan

The repository does not lack tools. It lacks **merges and four settings**: almost every capability sits in one of
five draft pull requests ([AUDIT.md](AUDIT.md)). The plan is therefore short, and most of it is the maintainer's
decision, not new code.

## Sequence

```mermaid
flowchart TD
    S["Phase 0: settings, about 10 minutes"] --> P2["Merge PR 2: license, CLA bot, scans, community files"]
    P2 --> P5["Merge PR 5 into PR 1's branch (interface in two languages)"]
    P5 --> P1["Merge PR 1: monitor safety and the Tests workflow"]
    P1 --> P3["Merge PR 3: specialized forms, AGENTS.md, triage runbook"]
    P3 --> P4["Close PR 4 without merging: superseded"]
    P4 --> P6["Merge this pull request: links, workflow checks, Python lint,<br/>weekly reports, draft release, these documents"]
    P6 --> V["Phase 2: verify on main, then require the checks"]
```

| Step | Who | Size | Depends on | Why this order |
| --- | --- | --- | --- | --- |
| Phase 0: settings | Maintainer | 4 clicks and 2 decisions | — | Stops possible charges and notification noise before anything else |
| PR 2 | Maintainer merges | Large (43 files, no product code) | Decision on Discussions | Gives the repository a license and puts the workflows on `main`, where they start working for every later pull request |
| PR 5 into PR 1's branch | Product thread or maintainer | Medium | — | PR 5 is built on PR 1. Merging it into PR 1's branch produces exactly the tree PR 5's checks already tested, and the push gives PR 1 the CodeQL run the ruleset is waiting for |
| PR 1 | Maintainer merges | Medium (product) | Update with `main` after PR 2 | Brings `Tests`; its four `suites` can then be required |
| PR 3 | Maintainer merges | Small | PR 2 (the two basic forms and `config.yml`) | Completes the forms; adds `AGENTS.md` |
| PR 4 | Maintainer closes | — | PR 3 merged | Its 7 forms are identical to PR 3's; its other 3 files conflict with PR 2's |
| This pull request | Maintainer merges | Small (no product code) | None; any position works | Its script tests run in CI through PR 2's `Repository scripts` workflow |

Alternative for PR 5: merge PR 1 first, then change PR 5's base to `main` and update its branch. Two more steps,
same result. The product thread owns that choice.

Tested: PR 2, PR 1, PR 5 and PR 3 merge together without a conflict and their suites pass on the result
([QA-REPORT.md](QA-REPORT.md)).

## Phases

**Phase 0 — settings only the maintainer can change.** Exact clicks in
[MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md): turn push protection on, remove the Copilot review rule, decide on the
AI scan, uninstall ECC Tools, decide on Discussions, correct the description and topics.

**Phase 1 — merges**, in the order above. Nothing here is merged by automation.

**Phase 2 — verification on `main`.** Each item is in [UNVERIFIED-ITEMS.md](UNVERIFIED-ITEMS.md) with its
procedure: the first Semgrep full scan and its SARIF upload, Dependabot reading its configuration, the forms
rendering, the CLA bot's first real run, CodeQL picking up workflow files. Only then add required checks: the
four `suites (…)`, `Semgrep (new findings)`, `Dependency review`, and optionally `Internal links`. Never a
path-filtered check (`Script tests`, `Workflow checks`, `Python correctness`), and not `CLA` until it has been seen working on a
Dependabot pull request.

**Phase 3 — small follow-ups**, each its own pull request by the thread that owns the file:

- Carry PR 4's better wording into PR 2's forms: "simulated clients only; do not activate real devices or
  accounts", the direct link to private reporting, "or consent bypasses".
- `CONTRIBUTING.md`: list all four JavaScript test files.
- `CLAUDE.md` and `CONTRIBUTING.md`: point to `AGENTS.md` instead of repeating its rules.
- `AGENTS.md`: one line that sends anyone who touches a workflow to `docs/repository-automation/`.
- `dependabot.yml`: two `pip` entries, for `/.github/lint` and `/.github/quality`, so the pinned zizmor, Ruff and
  Coverage.py receive update proposals.
- After PR 1 is on `main`: move the coverage step of `Weekly quality` into `Tests` and delete the weekly file.
- After the first scheduled runs: read the `Repository health` summary and confirm its findings match the
  Security and Actions tabs.

**Phase 4 — deferred until there is traffic or a decision.** Pull request labels, duplicate detection,
AI-assisted triage, a security score, browser tests of the demo, and a Windows installer build with its install
test. Conditions are in [CAPABILITY-MATRIX.md](CAPABILITY-MATRIX.md) and [QUALITY-GATES.md](QUALITY-GATES.md).

## Success criteria

- `main` has a license and every workflow in [AUTOMATION-ARCHITECTURE.md](AUTOMATION-ARCHITECTURE.md) has at
  least one successful run from `main`.
- A pull request cannot merge with failing tests (required checks set).
- One automation per responsibility; at most the CLA bot comments on an outside pull request.
- $0 in new subscriptions, with the two possible charges in Phase 0 closed.

## Measures

No baseline is invented: where nothing has happened yet, the table says how the number will be collected.

| Indicator | Today (17 December 2026) | How to collect |
| --- | --- | --- |
| Time managing issues | No data: 0 issues | Monthly: issues opened, and days from opening to first maintainer action (issue timeline) |
| Time reviewing pull requests | No data: nothing merged | Days from "ready for review" to merge, per pull request |
| Time to first response to a contributor | No data: no outside contributor | Minutes from a pull request's creation to its first comment; the CLA bot should make this one workflow run |
| Pull requests classified automatically | 0 %, by decision | Share of pull requests with a label at creation |
| Issues classified automatically | No data | Share of issues that carry a form's label when opened; expected 100 % |
| Duplicate detection accuracy (issues, pull requests) | Not applicable: no detector | Count duplicates closed by hand per month; that count is the case for adding a detector |
| False positives | Link checker: 0 in 458 links. actionlint: 0 in 11 workflows. Policy gate and zizmor: 0 in 11 workflows, after one documented exception (`cla.yml`). Ruff: 0 in four trees | Count check failures that needed no fix |
| CI time (median per workflow) | Tests 75 s · Semgrep 30 s · CodeQL on a pull request 57 s · Dependency review 14 s · Script tests 10 s | `gh api repos/FrankieBot/AirPilot-Windows-10-11/actions/runs` and the run timestamps |
| Test coverage | 17 December, merged tree, Linux: Python 71 % (statements and branches) · JavaScript 87.6 % of lines in the modules the tests load | The `Weekly quality` summary, per system, every Monday. No minimum is imposed |
| Security findings | Not readable from an agent session | Open alerts in the Security tab, by tool, monthly |
| Workflow success rate | 34 of 42 runs in 30 days (19 December 2026); the 8 failures were `Dependency review` while the dependency graph was off | The `Repository health` report, every Monday |
| Notifications from automation | ECC Tools: 1 comment per pull request, re-edited on every push | Comments by bot accounts per pull request (`issues/N/comments`) |
| Redundant workflows removed | 0 on `main` (nothing was there). Avoided: 10 duplicate form files (PR 4) and the candidates rejected as repeats in [TOOL-EVALUATION.md](TOOL-EVALUATION.md) | Rows marked REDUNDANT in [AUDIT.md](AUDIT.md) |
| Maintenance load | 8 pinned actions and Semgrep (Dependabot proposes updates once PR 2 is on `main`) · 4 pinned tools updated by hand until then (actionlint, zizmor, Ruff, Coverage.py) · 4 custom scripts with 149 tests | Dependabot pull requests per month; manual pin changes |
| New subscription cost per month | $0 for everything selected. Two exposures not verified: the Copilot review rule and the AI scan | Billing page, monthly |

**Semgrep and CodeQL review, four weeks after both are on `main`:** list code scanning alerts by tool. If every
Semgrep alert from `p/default` also has a CodeQL alert, drop `p/default` and keep `p/github-actions` and
`p/secrets`.
