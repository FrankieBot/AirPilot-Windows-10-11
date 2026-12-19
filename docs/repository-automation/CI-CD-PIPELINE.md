# CI/CD pipeline

What runs, when, and what it proves. There are three levels. Nothing in any of them deploys or publishes: the
last step of the release level is a draft that waits for the maintainer.

Checks that come from other open pull requests are marked with their number. Until those merge, the level is
incomplete on `main`.

## Level 1: every pull request

Goal: an answer in under five minutes, at no cost.

| Check | Runs when | Proves | Typical time |
| --- | --- | --- | --- |
| `suites (...)`, four jobs (PR 1) | Every pull request | The Python and JavaScript suites pass on Ubuntu and Windows Server, oldest and newest supported Python and Node | About 1.5 minutes for all four, in parallel |
| `Internal links` | Every pull request | No link between files of the repository is broken | Under 10 seconds |
| `Semgrep (new findings)` (PR 2) | Every pull request | The change adds no new finding | About 30 seconds |
| `Dependency review` (PR 2) | Every pull request | The change adds no dependency with a known vulnerability | Under 20 seconds |
| CodeQL (default setup) | Every pull request | No new code-scanning alert in Python or JavaScript | 1 to 2 minutes |
| `Workflow checks` | Only when a workflow or its rules change | Syntax, security audit and house rules for every workflow | 13 seconds |
| `Python correctness` | Only when a Python file changes | No syntax error, undefined name or misused comparison | 7 seconds |
| `Script tests` (PR 2) | Only when `.github/scripts/` changes | The repository's own scripts pass their tests | Under 10 seconds |
| `CLA` (PR 2) | Pull requests from other people | The contributor accepted the agreement | Under 10 seconds |

All of them cancel their own earlier run when a new commit arrives. The tests are already fast enough to run in
full on every pull request, so this repository has no reduced "smoke" subset: Level 1 runs the real suites.

Times for this pull request's checks are from their first runs ([QA-REPORT.md](QA-REPORT.md)); the others are
typical values from the pull requests they come from.

## Level 2: `main` and the weekly round

Goal: catch what a single pull request cannot show.

| Check | Runs when | Proves |
| --- | --- | --- |
| The Level 1 checks | Every push to `main` | The merged result still passes |
| `Semgrep (full scan)` (PR 2) | Mondays, 10:23 UTC | The whole tree against the current rules, not only the change |
| CodeQL | Weekly, GitHub's own schedule | The whole tree against the current queries |
| `Suites with coverage`, two jobs | Mondays, 10:17 UTC | The suites pass with coverage measured on Ubuntu and Windows Server. A report, no threshold |
| `Health report` | Mondays, 10:47 UTC | The repository's state against fixed rules: GREEN, AMBER or RED |
| Dependabot (PR 2) | Weekly | Pinned actions and tools are current |

A scheduled workflow runs only from the default branch. None of the Monday runs exists until this pull request is
merged.

## Level 3: release validation

Goal: nobody receives a file that was not tested, described and signed.

Started by the maintainer, from the Actions tab or with a version tag. Steps in
[RELEASE-MANAGEMENT.md](RELEASE-MANAGEMENT.md).

| Job | Does | Stops when |
| --- | --- | --- |
| `Release suites`, two jobs | Runs both suites on Ubuntu and Windows Server at the release commit | Any test fails |
| `Release files` | Builds the source zip and the portable demo, an SBOM and `SHA256SUMS` | The version is malformed, `CHANGELOG.md` has no section for it, a tracked file is missing from the zip, or the SBOM is not valid |
| `Draft release` | Re-checks the checksums, signs build provenance, creates a draft release | A checksum differs, or a release or tag with that version already exists |

A pull request that changes the release workflow runs the first two jobs as a rehearsal with version
`0.0.0-rehearsal`. The third job never runs for a pull request.

## What the pipeline does not prove

- **Windows 10 and 11.** The Windows jobs run on GitHub's Windows Server image. They show that the suites pass
  there. They are not evidence about a real Windows 10 or 11 desktop, its monitors, its DPI settings or its
  overlay behaviour.
- **The product on real applications.** Every suite uses synthetic images, fake clients and its own test windows.
  No job captures a screen, opens a camera or microphone, signs in to an AI account or downloads a model.
- **Design.** Passing checks say the change did not break what is tested.

## Design rules

1. A check with a path filter is never made required: when it does not start, a required check would wait
   forever ([QUALITY-GATES.md](QUALITY-GATES.md)).
2. One owner per job. The matrix of overlaps is in [CAPABILITY-MATRIX.md](CAPABILITY-MATRIX.md).
3. Scheduled work is weekly, short and on Mondays, so one look covers everything
   ([MAINTENANCE-SCHEDULE.md](MAINTENANCE-SCHEDULE.md)).
4. Every workflow obeys the rules in [SECURITY-BASELINE.md](SECURITY-BASELINE.md).
