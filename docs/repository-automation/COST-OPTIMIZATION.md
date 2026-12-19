# Cost optimization

The requirement is $0 in new spending and no new subscription. This page shows why the automation meets it, what
it consumes, and the one place where a charge may already exist.

## Bottom line

| Item | Cost | Basis |
| --- | --- | --- |
| Runner time for every workflow here | $0 | Standard GitHub-hosted runners are free in public repositories ([SOURCES.md](SOURCES.md)) |
| Code scanning, secret scanning, dependency review | $0 | Included for public repositories |
| Rulesets, Dependabot, dependency graph, attestations | $0 | Included on the Free plan for public repositories |
| actionlint, zizmor, Ruff, Coverage.py, Semgrep CE | $0 | Open-source tools run inside the free runner. No account, no token |
| The custom scripts | $0 | Python standard library. No service |
| AI services called by workflows | $0 | None is called |
| "AI Scan for pull requests" | **Unknown** | Already on before this work. GitHub documents it under paid AI credits. Only the maintainer can see Billing |

The last line is the only open cost question in the repository. It is decision 3 in
[MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md).

## What is consumed

Measured on 19 December 2026 with the health report, over the previous 30 days: **42 workflow runs, 23.9 minutes of
wall-clock time in total**. No artifact was stored.

Added by this pull request. Job times are from the first runs on 19 December 2026; GitHub counts each job as at
least one minute:

| Workload | Frequency | Consumption |
| --- | --- | --- |
| `Suites with coverage` | Weekly, 2 jobs | 14 and 30 seconds: 2 job-minutes a week |
| `Health report` | Weekly | 1 job-minute a week, estimated |
| `Workflow checks`, `Python correctness` | Only on pull requests that touch their files | 13 and 7 seconds: 1 job-minute each |
| `Release (draft)` | Per release or rehearsal | Rehearsal: 3 jobs, under 1 minute in total: 3 job-minutes |
| Stored artifacts | Health report, 30 days; release files, 14 days | Kilobytes for the report; under 1 MB per release set today |

Roughly 15 more job-minutes a month from the scheduled runs. In a public repository that costs nothing.

## If the repository ever became private

Recorded so the decision is made with numbers. Under a personal account, a private repository draws on the
account's included usage, and the published per-minute prices are $0.006 for Linux and $0.010 for Windows on
standard runners. At the current volume the whole automation would stay inside the included amount. The larger
changes would be functional, not financial: code scanning, secret scanning and dependency review would stop being
included, rulesets would need a paid plan, and attestations would stop being available. Review
[SECURITY-BASELINE.md](SECURITY-BASELINE.md) before changing visibility.

## How consumption is kept low

| Technique | Where |
| --- | --- |
| Path filters | `Workflow checks`, `Python correctness`, `Script tests`, the rehearsals: they run only when their files change |
| Cancel superseded runs | Every pull request workflow has a `concurrency` group with cancel-in-progress. The policy gate enforces it (WP007) |
| Timeouts on every job | 5 to 15 minutes. Enforced (WP004), so a stuck job cannot run for hours |
| Weekly, not daily | All scheduled work runs once, on Monday |
| Scripts before AI | Counting, comparing and classifying are done by deterministic scripts. No tokens are spent on them |
| No dependency installation for the product | The suites use the standard library. Only the small pinned tools are downloaded |
| Small pinned tools | actionlint is one binary; zizmor, Ruff and Coverage.py are single wheels |
| Short artifact retention | 14 and 30 days instead of the 90-day default |
| Grouped dependency updates (PR 2) | One pull request per ecosystem instead of one per package |
| One owner per job | No two tools do the same work ([CAPABILITY-MATRIX.md](CAPABILITY-MATRIX.md)) |

## What would add cost, and is therefore not used

| Not used | Why |
| --- | --- |
| Larger runners | Billed even in public repositories |
| Self-hosted runners | A machine to maintain, and unsafe for pull requests from forks |
| Hosted review, coverage or quality services | Freemium plans with limits that change; another account with access to the repository |
| AI review inside workflows | Needs a stored credential and spends subscription quota or API credit on every run ([AI-AGENTS.md](AI-AGENTS.md)) |
| Copilot automatic review | Needs a paid Copilot plan. The ruleset still carries the rule; removing it is a maintainer decision |

## Watching it

Monthly, in Settings, Billing and plans: confirm Actions shows $0 and read the line for AI credits. The weekly
health report prints the run count and total minutes, so a sudden rise is visible without opening Billing.
