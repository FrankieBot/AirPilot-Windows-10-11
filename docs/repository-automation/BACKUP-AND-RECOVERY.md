# Backup and recovery

What would be lost in each kind of accident, where the copies are, and how to get back. This covers the
repository. AirPilot stores no user data on any server, so there is no database to back up.

For switching off a single automation, see [ROLLBACK.md](ROLLBACK.md).

## What exists and where its copies are

| Asset | Lives in | Other copies | Lost if GitHub is the only copy |
| --- | --- | --- | --- |
| Code and history | GitHub | Every clone is a full copy: the maintainer's computer, any agent session | Nothing, while one clone exists |
| Open pull requests, their discussion and reviews | GitHub only | None. The branches are in clones; the conversation is not | Yes |
| Issues, releases, draft releases | GitHub only | Release files can be re-downloaded and kept | Yes |
| Rulesets and security settings | GitHub only | The ruleset's values were saved outside the repository on 17 December 2026 and are described in [AUDIT.md](AUDIT.md) | Re-created by hand |
| Alerts and their triage | GitHub only | None | Yes; a new scan finds the open ones again |
| Workflow run logs | GitHub, 90 days by default | None | Yes |
| Secrets | None are stored for this repository's workflows | Not applicable | Nothing |

## Routine

Quarterly, or before any risky operation, make a complete local copy. It takes a minute and uses only git:

```powershell
git clone --mirror https://github.com/FrankieBot/AirPilot-Windows-10-11.git AirPilot-backup-2026-12.git
```

A mirror holds every branch and tag. Keep it somewhere other than the working computer. To refresh an existing
mirror: `git remote update --prune` inside it.

For the things git does not carry, export when they matter:

- The ruleset: Settings, Rules, Rulesets, the ruleset's menu, **Export**. Keep the JSON file with the mirror.
- A release: download its files; `SHA256SUMS` lets anyone check them later.

None of this is automated. A scheduled backup would need a credential stored somewhere and a destination to pay
for or maintain; for a repository of this size a quarterly manual mirror is proportionate.

## Recovery

| Accident | Recovery | Loses |
| --- | --- | --- |
| A bad commit reached `main` | Revert it in a pull request (`git revert <sha>`). The ruleset blocks rewriting `main`, so history stays intact | Nothing |
| A merged pull request must be undone | The **Revert** button on the merged pull request opens the reverting pull request | Nothing |
| A branch was deleted | The pull request page offers **Restore branch**. Otherwise push it again from any clone that has it | Nothing, if a clone or the pull request exists |
| A workflow breaks every pull request | Disable that workflow in Actions; fix it in a pull request ([ROLLBACK.md](ROLLBACK.md)) | Nothing |
| A secret was committed | Revoke it at its provider first. Then remove it in a new commit. Rewriting history is a last resort, needs the maintainer's explicit decision and does not un-leak a secret in a public repository | The secret must be considered exposed |
| A draft or published release is wrong | [RELEASE-MANAGEMENT.md](RELEASE-MANAGEMENT.md) | Nothing |
| The ruleset was changed or removed | Import the exported JSON, or re-create it from the description in [AUDIT.md](AUDIT.md) | Nothing |
| The repository was deleted | GitHub can restore a deleted repository for a limited time from the account's settings. Otherwise create a new one and push the mirror: `git push --mirror <new url>` | Issues, pull request discussions, alerts and settings, unless GitHub's restore is used |
| The account is lost or locked | Account recovery with GitHub. Meanwhile the mirror is a complete, usable copy of the code | Access, until recovered |

## Protecting the account

The account is the real single point of failure. These are the maintainer's own settings and are not visible to
automation, so they are listed as a checklist, not as verified state:

- [ ] Two-factor authentication is on, with a second method registered.
- [ ] Recovery codes are saved somewhere offline.
- [ ] The account's email addresses are current.
- [ ] Installed GitHub Apps and authorized OAuth apps are ones still in use (Settings, Applications).

## Not verified

- Restoring from the mirror into a new repository has not been rehearsed.
- The period during which GitHub can restore a deleted repository was not checked against its documentation for
  this document.
