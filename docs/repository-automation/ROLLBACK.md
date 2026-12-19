# Rollback

How to turn off or undo each automation on its own. Nothing here touches product code, and no automation stores
state: removing one leaves nothing behind.

Changes to files go through a pull request, like any other change to `main`. To stop a workflow **at once**,
without a pull request: [Actions](https://github.com/FrankieBot/AirPilot-Windows-10-11/actions), choose the
workflow on the left, "…" menu, **Disable workflow**. The same menu enables it again.

If a check was made required and is then disabled or removed, take it out of the ruleset's list first
([ruleset](https://github.com/FrankieBot/AirPilot-Windows-10-11/rules/29756419)); otherwise every pull request
waits for a check that never comes.

## Added by this pull request

| Automation | Turn off now | Remove for good | What is lost |
| --- | --- | --- | --- |
| `Links` | Disable workflow "Links" | Delete `.github/workflows/links.yml`, `.github/scripts/check_links.py` and `.github/scripts/test_check_links.py` | Broken internal links are no longer reported |
| `Workflow lint` (job `Workflow checks`) | Disable workflow "Workflow lint" | Delete `.github/workflows/workflow-lint.yml`, `.github/scripts/workflow_policy.py` with its test, `.github/zizmor.yml` and the `workflow_policy` part of `.github/repo-maintenance.json` | Workflow mistakes and broken rules show up only after a merge |
| `Python lint` | Disable workflow "Python lint" | Delete `.github/workflows/python-lint.yml` and `.github/lint/ruff.toml`; when `Workflow lint` is gone too, the whole `.github/lint/` folder | Syntax errors and undefined names are found by the tests or not at all |
| `Repository health` | Disable workflow "Repository health" | Delete `.github/workflows/repo-health.yml`, `.github/scripts/repo_health.py` with its test and the `repo_health` part of `.github/repo-maintenance.json` | No weekly one-page summary; every fact stays visible in GitHub's own tabs |
| `Weekly quality` | Disable workflow "Weekly quality" | Delete `.github/workflows/quality-weekly.yml` and `.github/quality/` | No coverage figure |
| `Release (draft)` | Disable workflow "Release (draft)" | Delete `.github/workflows/release.yml` | Releases are assembled by hand, without checksums, SBOM or attestation |
| These documents | — | Delete `docs/repository-automation/` | Nothing runs from them |

A draft release the workflow created is removed from the
[Releases page](https://github.com/FrankieBot/AirPilot-Windows-10-11/releases) ("Delete"); the tag is deleted
separately on the Tags page. A published release can be edited or deleted the same way, but anyone may already
have downloaded it: [RELEASE-MANAGEMENT.md](RELEASE-MANAGEMENT.md).

Undo the whole pull request: before merging, close it. After merging, **Revert** on the merged pull request's
page opens a pull request that removes all of it.

## Arriving with other pull requests

Each is owned by the pull request named; the steps are the same pattern.

| Automation | Arrives with | Turn off now | Remove for good |
| --- | --- | --- | --- |
| `Tests` | PR 1 | Disable workflow "Tests" | Delete `.github/workflows/tests.yml` |
| `Semgrep` | PR 2 | Disable workflow "Semgrep" | Delete `.github/workflows/semgrep.yml` and `.github/semgrep/` |
| `Dependency review` | PR 2 | Disable workflow "Dependency review" | Delete `.github/workflows/dependency-review.yml` |
| `Repository scripts` | PR 2 | Disable workflow "Repository scripts" | Delete `.github/workflows/repo-scripts.yml` |
| CLA bot | PR 2 | Disable workflow "CLA" | Delete `.github/workflows/cla.yml` and `.github/scripts/cla_check.py` with its test. Comments already written stay as the record |
| Dependabot version updates | PR 2 | Close its pull requests | Delete `.github/dependabot.yml` |
| Issue forms | PRs 2 and 3 | — | Delete files in `.github/ISSUE_TEMPLATE/`; GitHub falls back to a blank issue |

## Settings

Each is the same switch, in the place [MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md) names.

| Setting | Undo |
| --- | --- |
| Push protection | **Disable** next to "Push protection". A single blocked push can also be allowed from the message GitHub prints, without turning the feature off |
| Copilot review rule removed | Tick it again in the ruleset |
| AI Scan for pull requests off | Turn it on again in the same page |
| ECC Tools uninstalled | Install it again from its page; its earlier comments remain |
| Discussions on | Untick it |
| Required status checks | Remove the check from the ruleset's list |
| CodeQL default setup | Advanced Security page, CodeQL analysis, "…", **Disable CodeQL**. The ruleset's "Require code scanning results" must be removed first, or nothing can merge |

## If something goes wrong after a merge

1. A workflow fails on `main` right after a merge: disable that workflow, then fix it in a pull request. The
   other workflows keep running.
2. A merge broke the product tests: **Revert** on that pull request's page. Squash merging keeps this to one
   commit per pull request.
3. The CLA bot comments wrongly or repeatedly: disable workflow "CLA" (it stops at once) and report it; its
   comments can be deleted by the maintainer.
4. Never fix a failing check by removing a test, skipping a job or loosening the ruleset.
