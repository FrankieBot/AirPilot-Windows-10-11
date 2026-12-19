# Maintenance schedule

Everything that happens on a clock, and what the maintainer does about it. All scheduled runs are on Monday
morning so that one look covers the week. Times are UTC; Puerto Rico is four hours behind all year.

Scheduled workflows run only from `main`. Nothing below starts until the pull request that adds it is merged.

## Automatic

| When | What | Source | Runner time | Result goes to |
| --- | --- | --- | --- | --- |
| Monday 10:17 | `Weekly quality`: both suites with coverage, Ubuntu and Windows Server | This pull request | 2 jobs, 14 and 30 seconds when first run | The run's summary |
| Monday 10:23 | `Semgrep (full scan)` | PR 2 | About 1 minute, estimated | Security tab |
| Monday 10:47 | `Repository health` | This pull request | Under 1 minute, estimated | The run's summary and a 30-day artifact |
| Weekly | CodeQL default setup | GitHub setting | 1 to 2 minutes | Security tab |
| Weekly | Dependabot version updates | PR 2 | Not measured yet | Pull requests, grouped |
| Every pull request and push to `main` | Level 1 checks ([CI-CD-PIPELINE.md](CI-CD-PIPELINE.md)) | PR 1, PR 2, this pull request | About 3 minutes of wall-clock time | The pull request |

The estimates are replaced with measured values after the first month of scheduled runs. Runner time on GitHub-hosted runners is
free for a public repository ([COST-OPTIMIZATION.md](COST-OPTIMIZATION.md)).

**A caveat that matters for a quiet repository.** GitHub disables scheduled workflows in a public repository after
60 days without activity. The health report raises rule A4 when that has happened, but it cannot report its own
shutdown: if no Monday summary appears, open the Actions tab and re-enable the workflow.

## The maintainer's routine

| How often | Time | What |
| --- | --- | --- |
| Weekly, Monday | 5 minutes | Open the latest `Repository health` run. GREEN: nothing to do. AMBER: read the listed items and decide. RED: act the same day |
| Weekly, Monday | 2 minutes | Glance at the `Weekly quality` summary: suites passing, coverage not falling sharply |
| Weekly | As needed | Merge or close Dependabot pull requests once their checks pass |
| Monthly | 15 minutes | Security tab: triage code scanning, Dependabot and secret scanning alerts. Billing: confirm $0 for Actions and check the AI scan line |
| Quarterly | 30 minutes | Read [UNVERIFIED-ITEMS.md](UNVERIFIED-ITEMS.md) and close what can now be verified. Review the exceptions in `.github/repo-maintenance.json`. Refresh the off-site copy ([BACKUP-AND-RECOVERY.md](BACKUP-AND-RECOVERY.md)) |
| Per release | 15 minutes | [RELEASE-MANAGEMENT.md](RELEASE-MANAGEMENT.md) |
| When a tool is updated by hand | 10 minutes | actionlint, zizmor, Ruff, Coverage.py: new version and new SHA-256 together, as described in [MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md) |

## On demand

| Need | How |
| --- | --- |
| A health report now | Actions, `Repository health`, **Run workflow** |
| A coverage report now | Actions, `Weekly quality`, **Run workflow** |
| A release rehearsal | Actions, `Release (draft)`, **Run workflow**, leave the version empty |
| An explanation of a report | Ask an AI assistant in a session and give it the report ([AI-AGENTS.md](AI-AGENTS.md)) |

## Not scheduled, on purpose

- No daily run. A repository of this size changes weekly at most; a daily report would be noise.
- No AI on a schedule. It would need a stored credential and would spend subscription quota unattended.
- No automatic closing of stale issues or pull requests.
- No automatic merge of dependency updates.
