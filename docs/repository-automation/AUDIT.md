# Repository audit

State of `FrankieBot/AirPilot-Windows-10-11` on 17 December 2026 (UTC), read through the GitHub REST API with a
token that can read the repository but cannot change settings. Nothing was changed. A workflow file that exists
is not counted as working: each row names the evidence.

Read again on 18 and 19 December 2026: see
[Revalidation](#revalidation-on-18-and-19-december-2026). Where a row changed, the inventory below already shows
the new state.

## Documents in this folder

| File | What it answers |
| --- | --- |
| `AUDIT.md` (this file) | What exists today, with evidence |
| [CAPABILITY-MATRIX.md](CAPABILITY-MATRIX.md) | Which single automation owns each job, and the overlaps avoided |
| [AUTOMATION-ARCHITECTURE.md](AUTOMATION-ARCHITECTURE.md) | Triggers, permissions and trust boundaries of every workflow |
| [TOOL-EVALUATION.md](TOOL-EVALUATION.md) | Every candidate tool: license, cost, decision |
| [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md) | Merge order, phases, success metrics |
| [QA-REPORT.md](QA-REPORT.md) | Tests run, commands, real results |
| [UNVERIFIED-ITEMS.md](UNVERIFIED-ITEMS.md) | What could not be verified, and how to verify it |
| [MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md) | What the maintainer does, and the settings only he can change |
| [ROLLBACK.md](ROLLBACK.md) | How to turn each automation off |

The documents added on 19 December 2026 (security baseline, pipeline, quality gates, schedule, costs, releases,
backup, agents, sources) are indexed in [README.md](README.md).

## The default branch

- `main` is at `987264c`: 35 files, product code and `CLAUDE.md`. It has **no `.github/` folder**, no license file,
  no `CONTRIBUTING`, `SECURITY`, `CODEOWNERS`, issue forms or pull request template. GitHub's community profile
  scores it 28 %.
- **Effective license: none.** GitHub reports `license: null`, so the legal default applies (all rights reserved).
  The PolyForm model exists only in pull request 2.
- 0 issues, 0 releases, 0 tags. 6 open draft pull requests (5 on 17 December, plus this one), none merged or
  closed.

Everything the earlier audit listed as "existing" (Semgrep, Dependabot, the CLA bot, tests in CI, community files,
forms, the license) is **in pending pull requests, not on `main`**.

## Pull requests

| PR | Head | Base | Files | Content | Merge state | Checks on the head |
| --- | --- | --- | --- | --- | --- | --- |
| [1](https://github.com/FrankieBot/AirPilot-Windows-10-11/pull/1) | `10176db` | `main` | 22 | Monitor-target safety; `tests.yml` | `blocked` | 4 `suites` green; **no CodeQL run** (pushed before CodeQL was set up), which the ruleset requires |
| [2](https://github.com/FrankieBot/AirPilot-Windows-10-11/pull/2) | `bf7ba8c` | `main` | 43 | License, CLA bot, Semgrep, Dependabot, dependency review, community files, README translations | `clean` | CodeQL, Semgrep (new findings), Script tests, Dependency review green |
| [3](https://github.com/FrankieBot/AirPilot-Windows-10-11/pull/3) | `0d5e039` | `main` | 9 | 7 specialized issue forms, `AGENTS.md`, `docs/Governance.md` | `clean` | CodeQL green |
| [4](https://github.com/FrankieBot/AirPilot-Windows-10-11/pull/4) | `7a0f1cc` | `main` | 10 | The same 7 forms, plus its own `bug_report.yml`, `feature_request.yml`, `config.yml` | `clean` | CodeQL green |
| [5](https://github.com/FrankieBot/AirPilot-Windows-10-11/pull/5) | `8ec0807` | PR 1's branch | 28 | Spanish and English interface | `clean` | 4 `suites` green; no CodeQL (its base is not `main`) |

Overlap, measured with `git merge-tree`:

- PR 3 and PR 4 carry **byte-identical copies** of the 7 specialized forms.
- PR 2 and PR 4 **conflict** on `bug_report.yml`, `feature_request.yml` and `config.yml` (both add them).
- PR 2 + PR 1 + PR 5 + PR 3 merge with no conflict (94 files); results in [QA-REPORT.md](QA-REPORT.md).

## Settings read

| Setting | Value |
| --- | --- |
| Visibility, default branch | public, `main` |
| Description and topics | Description starts "Open-source alternative to…"; topics include `open-source` |
| Issues / Projects / Wiki / Discussions | on / on / on / **off** |
| Merge methods at repository level | merge commit, squash and rebase all allowed (the ruleset narrows `main` to squash) |
| Auto-merge, delete head branches | off, off |
| Secret scanning | **enabled** |
| Push protection | **disabled** |
| Non-provider patterns, validity checks | disabled, disabled |
| Dependabot security updates | enabled |
| Dependency graph | on (the SBOM endpoint answers) |
| Private vulnerability reporting | enabled |
| CodeQL default setup | configured; languages JavaScript/TypeScript and Python; weekly; **`actions` not included** |
| Classic branch protection | none (the ruleset below is the only protection) |

### Ruleset "Protect Main Branch" (id 29756419, active, no bypass actors)

- No deletion, no force push.
- Pull request required: 0 approvals, stale reviews dismissed, conversations must be resolved, squash only.
- Code scanning results required: CodeQL, security alerts `high_or_higher`, alerts `errors`.
- Status checks required, strict (branch up to date): **the list of checks is empty**, so no test gates a merge.
- **Copilot code review** on every push, drafts included. No Copilot review has appeared on any pull request.

## Automation that runs today

| What | Source | Evidence |
| --- | --- | --- |
| CodeQL | GitHub default setup (no file) | Succeeded on `main` and on PRs 2, 3, 4 |
| "Code scanning AI findings" | GitHub "AI Scan for pull requests" (no file) | 3 runs, on PRs 2, 3, 4, all succeeded |
| Tests (`suites`, Windows and Ubuntu) | `tests.yml` on PR 1's branch | 4 runs, 4 succeeded |
| Semgrep (new findings) | `semgrep.yml` on PR 2's branch | 10 runs, 10 succeeded |
| Dependency review | `dependency-review.yml` on PR 2's branch | 10 runs: 8 failed while the dependency graph was off, 2 succeeded since |
| Script tests | `repo-scripts.yml` on PR 2's branch | 6 runs, 6 succeeded |
| ECC Tools | Third-party GitHub App (`ecc-tools[bot]`) | One audit comment on each of the 5 pull requests, re-edited on every push |

38 workflow runs in total. Workflows on a pull request branch run only for that pull request; none is active for
the repository until it reaches `main`.

**ECC Tools** holds `contents: write`, `issues: write` and `pull_requests: write` and listens to pushes, pull
requests and issue comments. Its listing says "Free plan for public repos and open source. Paid plans for private
repos, hosted audits, and team rollout". Its comments are generic heuristics, and nothing in the repository depends
on it.

## Capability inventory

Classes: ACTIVE AND VERIFIED · CONFIGURED BUT NOT VERIFIED · PARTIALLY IMPLEMENTED · PENDING PULL REQUEST ·
MISSING · REDUNDANT · INCOMPATIBLE · BLOCKED BY SUBSCRIPTION · UNKNOWN · ACCESS REQUIRED · NOT APPLICABLE.
ACCESS REQUIRED means the token could not read it. It never means the thing is absent.

| Capability | Class | Where and evidence |
| --- | --- | --- |
| Branch protection for `main` | ACTIVE AND VERIFIED | Ruleset above |
| Required tests before merge | PARTIALLY IMPLEMENTED | Rule on, list empty |
| Static analysis (CodeQL) | ACTIVE AND VERIFIED | Default setup; successful runs |
| Static analysis of workflow files by CodeQL | NOT APPLICABLE today | No workflow file on `main`; `actions` is not a configured language. Re-check after the first merge |
| Static analysis (Semgrep, new findings on PRs) | PENDING PULL REQUEST | PR 2; 10 of 10 runs |
| Semgrep full scan and SARIF upload | PENDING PULL REQUEST | PR 2; **never run** (it starts only from `main`) |
| Secret scanning | ACTIVE AND VERIFIED | Setting enabled; the alert list is not readable from here |
| Push protection | MISSING | Free for public repositories; disabled |
| Dependency graph | ACTIVE AND VERIFIED | SBOM endpoint answers |
| Dependabot alerts | ACCESS REQUIRED | API answers 403 |
| Dependabot version updates | PENDING PULL REQUEST | `dependabot.yml` in PR 2; never parsed by GitHub on `main` |
| Dependency review on PRs | PENDING PULL REQUEST | PR 2; green since the graph was enabled |
| Private vulnerability reporting | ACTIVE AND VERIFIED | `enabled: true` |
| Security policy | PENDING PULL REQUEST | `SECURITY.md` in PR 2 |
| Workflow security analysis | PENDING PULL REQUEST | Semgrep `p/github-actions` in PR 2; zizmor and the repository's own policy gate in this pull request |
| Workflow syntax validation | PENDING PULL REQUEST | `workflow-lint.yml`, this pull request |
| Python and JavaScript tests in CI, Windows and Linux | PENDING PULL REQUEST | `tests.yml` in PR 1; 4 jobs green |
| Generated demo matches its generator | ACTIVE AND VERIFIED (as a test) | `tests/test_layers.py` asserts it; it runs in CI once PR 1 merges |
| Tests for automation scripts | PENDING PULL REQUEST | `repo-scripts.yml` in PR 2 |
| Python correctness lint | PENDING PULL REQUEST | `python-lint.yml`, this pull request: four Ruff rule groups, 0 findings today |
| JavaScript linting | MISSING, by decision | Measured: no defect found; see [TOOL-EVALUATION.md](TOOL-EVALUATION.md) |
| Test coverage reporting | PENDING PULL REQUEST | `quality-weekly.yml`, this pull request: weekly, report only, no minimum |
| Automated review comments | REDUNDANT | Three sources already: CodeQL annotations, AI scan, ECC Tools |
| Copilot code review rule | BLOCKED BY SUBSCRIPTION | Needs a paid Copilot plan and consumes AI credits |
| License, notice, commercial terms | PENDING PULL REQUEST | PR 2 |
| CLA acceptance bot | PENDING PULL REQUEST | PR 2; 35 simulated cases pass; cannot run before `main` |
| `CODEOWNERS`, PR template, contributing guide, code of conduct, support | PENDING PULL REQUEST | PR 2 |
| Issue forms: bug and feature | PENDING PULL REQUEST | PR 2, and again in PR 4 (REDUNDANT) |
| Issue forms: 7 specialized | PENDING PULL REQUEST | PR 3, and again in PR 4 (REDUNDANT) |
| Labels | ACTIVE AND VERIFIED | 14 labels; every label the forms apply exists |
| Automatic labels on issues | PENDING PULL REQUEST | The forms apply them |
| Automatic labels on pull requests | MISSING, by decision | No traffic yet |
| First-contributor message | PENDING PULL REQUEST | The CLA bot's request is the first message |
| Duplicate detection, stale handling | NOT APPLICABLE | 0 issues, 0 outside pull requests |
| Discussions | MISSING | Disabled, yet linked from PR 2's `config.yml` and `SUPPORT.md` |
| Projects, saved replies | ACCESS REQUIRED | Account-level; not readable |
| Agent instructions | PARTIALLY IMPLEMENTED | `CLAUDE.md` on `main`; `AGENTS.md` in PR 3 |
| Maintainer triage runbook | PENDING PULL REQUEST | `docs/Governance.md` in PR 3 |
| Changelog, roadmap, README translations | PENDING PULL REQUEST | PR 2 |
| Internal link validation | PENDING PULL REQUEST | `links.yml`, this pull request |
| Release validation, checksums, SBOM, build provenance | PENDING PULL REQUEST | `release.yml`, this pull request. It stops at a draft. The job that creates the draft has never run: [UNVERIFIED-ITEMS.md](UNVERIFIED-ITEMS.md) |
| Weekly repository health report | PENDING PULL REQUEST | `repo-health.yml` and `repo_health.py`, this pull request; 39 simulated cases, one real read-only run and two runs on GitHub |
| Workflow rules enforced by a check | PENDING PULL REQUEST | `workflow_policy.py`, this pull request; 30 simulated cases |
| Windows installer build and its install test | NOT APPLICABLE | AirPilot has no installer; packaging needs the maintainer's approval |
| OpenSSF Scorecard | MISSING, by decision | Deferred: [TOOL-EVALUATION.md](TOOL-EVALUATION.md) |
| Browser tests of the demo | MISSING | Would add a dependency: needs the maintainer's approval |

## The earlier audit's 21 open items

| # | Item | Finding |
| --- | --- | --- |
| 1 | Contents of every branch's `.github` | **Verified.** `main`: none. PR 1: 1 workflow. PR 2: 4 workflows, 2 scripts, 3 forms, PR template, `CODEOWNERS`, `dependabot.yml`. PR 3: 7 forms. PR 4: 10 forms. PR 5: PR 1's |
| 2 | Active workflows on the default branch | **Verified: none from files.** Only GitHub's own CodeQL and AI scan |
| 3 | CodeQL configuration and history | **Verified**, see above. Alert counts not readable |
| 4 | Dependabot on the default branch | **Not live.** The file is only in PR 2 |
| 5 | Full Semgrep scans and SARIF uploads | **Never happened.** The job runs only from `main` |
| 6 | CLA bot live | **Not possible yet**; see [UNVERIFIED-ITEMS.md](UNVERIFIED-ITEMS.md) |
| 7 | CLA bot with outside contributors, Dependabot, bots | Simulated only (35 cases) |
| 8 | CLA as a required check | **Verified: not required.** No check is required |
| 9 | The "three security and quality indicators" | Not identifiable with certainty. The three GitHub-side mechanisms found are CodeQL, the AI scan and the Copilot review rule |
| 10 | Secret scanning and push protection | **Verified:** enabled, disabled |
| 11 | Installed apps | Partly: ECC Tools and the Claude app seen through their activity; the full list is not readable |
| 12 | Rulesets and branch protection | **Verified**, see above |
| 13 | Required checks and reviews | **Verified:** no check listed; 0 approvals; CodeQL gate |
| 14 | Discussions | **Verified: off** |
| 15 | Issue forms render | Structure and labels checked offline for all 20 form files; rendering needs `main` |
| 16 | Saved replies | Not readable |
| 17 | Hidden labeling, replies, duplicate detection or review | **Verified by reading every workflow:** none, apart from the CLA bot's comments, the AI scan and ECC Tools |
| 18 | PolyForm terms effective | **Verified: no.** Not merged |
| 19 | Consistent terminology | **Verified: inconsistent**, see below |
| 20 | Behaviour on Windows 10 and 11 | Not part of this work. A Windows Server runner is not that evidence |
| 21 | Candidate tools | Licenses and costs verified in [TOOL-EVALUATION.md](TOOL-EVALUATION.md); maintenance dates only where a registry publishes them |

## Inconsistencies to correct

1. The description and the `open-source` topic contradict the source-available license proposed in PR 2. Only the
   maintainer can edit them.
2. PR 2's `config.yml` and `SUPPORT.md` link to Discussions, which is off: the links answer 404.
3. PR 2's `CONTRIBUTING.md` test command names 2 of the 4 JavaScript test files that exist after PRs 1 and 5.
4. Once PR 3 adds `AGENTS.md`, `CLAUDE.md` and `CONTRIBUTING.md` should point to it instead of repeating rules.
5. The ruleset requires a Copilot review that the account's plan may not provide, and that costs AI credits where
   it does.

None of these is changed by this pull request: 1 and 5 are settings, 2 to 4 belong to other pull requests.

## Revalidation on 18 and 19 December 2026

Read again with the same read-only token. **No setting changed and nothing merged** since 17 December.

- `main` is still `987264c`, without a `.github/` folder.
- Six open draft pull requests, none merged: PR 1 `10176db`, PR 2 `bf7ba8c`, PR 3 `0d5e039`, PR 4 `7a0f1cc`,
  PR 5 `8ec0807`, and this one.
- Ruleset 29756419 is unchanged: required status checks still on with an empty list, the Copilot review rule
  still present. Push protection is still disabled. None of the settings steps in
  [MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md) has been done.
- The health report added by this pull request was run against the repository on 19 December 2026 at 00:18 UTC.
  Result: **AMBER**, three findings. Push protection is off; the ruleset asks for status checks but lists none;
  `Dependency review` passed 2 of its 10 runs (the 8 failures date from before the dependency graph was
  enabled). 42 workflow runs in 30 days, 34 passed. Code scanning, Dependabot and secret scanning alerts:
  ACCESS REQUIRED (HTTP 403 for this token).
- The same report, run by GitHub Actions on this pull request at 00:59 UTC, could read the code scanning list.
  Result: **RED**. Three open code scanning alerts of high severity. Their rule, file and branch are visible only
  to the maintainer, in the Security tab. Dependabot and secret scanning alerts, and the security settings:
  still ACCESS REQUIRED for the workflow's token.
