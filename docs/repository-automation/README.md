# Repository maintenance

How this repository is kept safe, tested and releasable by one maintainer, with free tools and no standing
service. Everything here describes the repository's automation. It says nothing about whether AirPilot itself
works on Windows 10 or 11: that has its own validation path in [Verificacion.md](../Verificacion.md).

Start with [EXECUTIVE-SUMMARY.md](EXECUTIVE-SUMMARY.md). For the weekly routine, go to
[MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md).

## Documents

| Question | File |
| --- | --- |
| Where do things stand, in one page? | [EXECUTIVE-SUMMARY.md](EXECUTIVE-SUMMARY.md) |
| What exists today, with evidence? | [AUDIT.md](AUDIT.md) (the repository audit) |
| Which automation owns each job? | [CAPABILITY-MATRIX.md](CAPABILITY-MATRIX.md) |
| How do the workflows fit together, and what may each one touch? | [AUTOMATION-ARCHITECTURE.md](AUTOMATION-ARCHITECTURE.md) |
| Which security controls are on, and what do the workflow rules require? | [SECURITY-BASELINE.md](SECURITY-BASELINE.md) |
| What runs on a pull request, on `main`, and for a release? | [CI-CD-PIPELINE.md](CI-CD-PIPELINE.md) |
| What blocks a merge or a release, and what only reports? | [QUALITY-GATES.md](QUALITY-GATES.md) |
| Why this tool and not that one? | [TOOL-EVALUATION.md](TOOL-EVALUATION.md) |
| In what order does it all land? | [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md) |
| What does the maintainer do, and when? | [MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md), [MAINTENANCE-SCHEDULE.md](MAINTENANCE-SCHEDULE.md) |
| How is a release prepared? | [RELEASE-MANAGEMENT.md](RELEASE-MANAGEMENT.md) |
| What does it cost, and what keeps it at $0? | [COST-OPTIMIZATION.md](COST-OPTIMIZATION.md) |
| Where do AI agents help, and where are they kept out? | [AI-AGENTS.md](AI-AGENTS.md) |
| How is the repository backed up and restored? | [BACKUP-AND-RECOVERY.md](BACKUP-AND-RECOVERY.md) |
| How is one automation switched off? | [ROLLBACK.md](ROLLBACK.md) |
| What was tested, and with what result? | [QA-REPORT.md](QA-REPORT.md) |
| What could not be verified? | [UNVERIFIED-ITEMS.md](UNVERIFIED-ITEMS.md) |
| Which official sources back the claims? | [SOURCES.md](SOURCES.md) |

## The framework behind it

The pieces below are the "3AiS Co. Repository Maintenance Framework", version 1.0.0. They are written to be copied
to another repository and adjusted there, not shared through a service.

| Piece | Files | What it needs |
| --- | --- | --- |
| Workflow policy gate | `.github/scripts/workflow_policy.py`, its test, `.github/repo-maintenance.json` | Python 3.10 or later. No package, no network |
| Workflow checks | `.github/workflows/workflow-lint.yml`, `.github/zizmor.yml`, `.github/lint/requirements.txt` | A GitHub-hosted Linux runner |
| Health report | `.github/scripts/repo_health.py`, its test, `.github/workflows/repo-health.yml` | Python and the GitHub CLI with a read-only token |
| Python correctness lint | `.github/workflows/python-lint.yml`, `.github/lint/ruff.toml` | Only for repositories with Python |
| Weekly quality report | `.github/workflows/quality-weekly.yml`, `.github/quality/requirements.txt` | The repository's own test commands |
| Draft release | `.github/workflows/release.yml` | A `CHANGELOG.md` with one section per version |
| Internal link check | `.github/scripts/check_links.py`, its test, `.github/workflows/links.yml` | Python. No package, no network |

### Principles

1. **A script collects; a person decides.** Facts come from deterministic programs with fixed rules. No model is
   asked to count, compare or classify what a script can.
2. **Fail closed.** A file the policy gate cannot read is a failure. A list the health report cannot read is
   "ACCESS REQUIRED", never zero. A release without its changelog section, checksum or SBOM is not created.
3. **Least privilege.** Every workflow starts with no permissions; each job asks for what it uses. Only one job in
   the repository can write, and only for a release the maintainer starts.
4. **Outside contributions are data.** Code from a fork runs only with a read-only token and no secrets.
5. **Pinned and checked.** Actions by commit, tools by version and SHA-256.
6. **Nothing irreversible is automatic.** No merge, close, publish or setting change happens without the
   maintainer. Every piece has a one-step way off in [ROLLBACK.md](ROLLBACK.md).
7. **Evidence over files.** A workflow file is not counted as working until a run proves it.
8. **Cost is a requirement.** $0 in new services; scheduled work is weekly and short.

### Using it in another repository

1. Copy the pieces that apply. The two scripts and their tests are the same everywhere; they carry
   `FRAMEWORK_VERSION`, so two repositories can be compared.
2. Run `python -B .github/scripts/workflow_policy.py`. Fix what it reports, or record an exception with its
   reason in `.github/repo-maintenance.json`.
3. Run `python -B .github/scripts/repo_health.py --repo OWNER/NAME` and read the first report before scheduling
   anything.
4. Replace the test commands in the weekly and release workflows with that repository's own.
5. Decide the required checks last, after each workflow has passed from the default branch
   ([QUALITY-GATES.md](QUALITY-GATES.md)).

A repository that follows another project can add an `upstream` entry to the health report's settings: the report
then says how many releases behind it is, and says "unknown" when it cannot tell.
