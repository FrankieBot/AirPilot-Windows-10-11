# Maintainer guide

How to run the repository with the least manual work. The principle: **automation checks, the maintainer
decides.** Nothing merges, closes, labels, releases or changes a setting by itself.

Agent sessions cannot change repository settings; every item under "Settings" is a click only the maintainer can
make. Setting names are written as GitHub shows them.

## 0. First: the three open code scanning alerts

The health report's first run on GitHub (19 December 2026) counted three open code scanning alerts of high
severity. Only the maintainer can read them.

1. Open [Security, Code scanning](https://github.com/FrankieBot/AirPilot-Windows-10-11/security/code-scanning).
2. For each alert, read the file and line it points to. Note the tool and the branch shown on the alert.
3. A real defect: ask for a fix in a pull request, naming the alert. A false alarm or test code: **Dismiss
   alert**, choose the reason, write one line.
4. The next health report turns from RED when none of high or critical severity is left open.

Do not paste an alert's details into a public issue or pull request while it is open.

## 1. Settings, once (about 10 minutes)

| # | What | Where | Why |
| --- | --- | --- | --- |
| 1 | Turn on **Push protection** | [Settings, Advanced Security](https://github.com/FrankieBot/AirPilot-Windows-10-11/settings/security_analysis), "Secret Protection", **Enable** next to "Push protection" | Free. Refuses a push that contains a recognised credential before it is stored |
| 2 | Remove the Copilot review rule | [Ruleset "Protect Main Branch"](https://github.com/FrankieBot/AirPilot-Windows-10-11/rules/29756419): untick "Automatically request Copilot code review", **Save changes** | It is a paid-plan feature charged per review; it has never produced a review here |
| 3 | Check the AI scan's cost | [Billing](https://github.com/settings/billing): look for "Code Security AI Credits". To turn the feature off: the Advanced Security page above, "Code scanning", "AI Scan for pull requests" | Keeps the $0 requirement provable |
| 4 | Uninstall ECC Tools | [Installed GitHub Apps](https://github.com/FrankieBot/AirPilot-Windows-10-11/settings/installations), "ECC Tools", **Configure**, **Uninstall** | Write access for a third party, one notification per push, nothing depends on it |
| 5 | Decide on Discussions | [Settings, General](https://github.com/FrankieBot/AirPilot-Windows-10-11/settings), "Features", tick "Discussions" | PR 2 sends questions there. If it stays off, ask for those links to be removed instead |
| 6 | Correct the public wording | Repository page, gear beside "About": replace "Open-source" in the description; remove the topic `open-source` | The proposed license is source-available |
| 7 | Check Actions settings | [Settings, Actions, General](https://github.com/FrankieBot/AirPilot-Windows-10-11/settings/actions) | Expected: "Read repository contents and packages permissions"; "Allow GitHub Actions to create and approve pull requests" unticked; approval required for first-time contributors |

Rollback for each: the same switch ([ROLLBACK.md](ROLLBACK.md)).

## 2. Merging the pending pull requests

Order and reasons: [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md). For each one:

1. Open the pull request. If GitHub offers **Update branch**, press it and wait for the checks.
2. All checks green, nothing "pending" for more than a few minutes.
3. **Ready for review**, then **Squash and merge**.
4. Open [Actions](https://github.com/FrankieBot/AirPilot-Windows-10-11/actions) and see the runs for `main`
   finish green before the next merge.

PR 1 shows "blocked" until its branch receives a new commit (step 1 does that): the ruleset wants a CodeQL result
for its latest commit.

## 3. After the merges: require the checks

In the [ruleset](https://github.com/FrankieBot/AirPilot-Windows-10-11/rules/29756419), "Require status checks to
pass", **Add checks**:

- `suites (windows-latest, 3.10)`, `suites (windows-latest, 3.14)`, `suites (ubuntu-latest, 3.10)`,
  `suites (ubuntu-latest, 3.14)`
- `Semgrep (new findings)`
- `Dependency review`
- Optional: `Internal links`

Do **not** add `Script tests`, `Workflow checks`, `Python correctness`, `Health report`, or any job of
`Weekly quality` or `Release (draft)`: they start only when certain files change, on a schedule or for a release, and
a required check that never starts blocks the pull request forever. Do not add `CLA` until it has worked on a Dependabot
pull request and on an outside one ([UNVERIFIED-ITEMS.md](UNVERIFIED-ITEMS.md)).

## 4. Day to day

| It arrives | What happens by itself | What the maintainer does |
| --- | --- | --- |
| A pull request from outside | Checks run with a read-only token. The CLA bot asks once for the acceptance sentence | Possibly approve the first run for a new contributor. Read it when everything is green. Squash and merge, or say what is missing |
| The weekly Dependabot pull request | Checks run | Green: merge. Red: leave it and ask an agent thread |
| An issue | The form labels it and requires the basics | Answer, or follow `docs/Governance.md` (PR 3) |
| A security report | It arrives privately as an advisory draft | Follow `SECURITY.md` (PR 2). Never discuss it in a public issue |
| An alert email from GitHub (secret, dependency, code scanning) | — | Open the [Security tab](https://github.com/FrankieBot/AirPilot-Windows-10-11/security) |
| Monday's `Repository health` and `Weekly quality` runs | Each writes a summary. `Repository health` turns red only for a RED finding | Open the run's summary. GREEN: nothing to do. AMBER or RED: the findings table says what and where |
| A version is ready to publish | Nothing, until the maintainer starts `Release (draft)` | Follow [RELEASE-MANAGEMENT.md](RELEASE-MANAGEMENT.md): the workflow stops at a draft |

### When a check is red

| Check | It means | Do |
| --- | --- | --- |
| `suites (…)` | A product test fails on that system | Do not merge. The log names the test |
| `CodeQL`, `Semgrep (new findings)` | The change introduces a pattern the scanner flags | Read the finding; fix or justify it in the pull request |
| `Dependency review` | The change adds a dependency with a known vulnerability | Do not merge; choose another version |
| `Internal links` | A link points to a file or heading that is not there; the annotation shows the line | Fix the link, or the name it points to |
| `Workflow checks` | A workflow file breaks one of the repository's rules (the message starts with `WP` and names the rule), has a syntax mistake, or has a pattern zizmor considers unsafe | Fix it before merging: the message gives the file, the line and what to change. If the file is right and the tool is old, update the tool (below) |
| `Python correctness` | A Python file has a syntax error or uses a name that does not exist | Do not merge; the annotation shows the line |
| `Health report` (Mondays) | A RED finding: a workflow's latest run on `main` failed, or an open high or critical alert | Open the summary; the finding names the workflow or the alert count |
| `Suites with coverage (…)` (Mondays) | A product test fails on that system on `main` | Same as `suites (…)` |
| `Release suites (…)`, `Release files`, `Draft release` | The release commit fails a suite, `CHANGELOG.md` has no section for the version, or a file does not match its checksum | Nothing was published. Fix it and start the release again: [RELEASE-MANAGEMENT.md](RELEASE-MANAGEMENT.md) |
| `Script tests` | A change broke the CLA bot or the link checker | Do not merge |
| `CLA` | A contributor has not accepted yet | Wait for their comment |

## 5. Keeping it current

- **Actions and Semgrep:** Dependabot proposes the updates. Merge when green.
- **actionlint:** in `.github/workflows/workflow-lint.yml`, change `VERSION` and `SHA256` together. The SHA-256
  is the `linux_amd64` line of `actionlint_<version>_checksums.txt` on the
  [release page](https://github.com/rhysd/actionlint/releases). A wrong value stops the job; it cannot run an
  unverified file.
- **zizmor, Ruff, Coverage.py:** each is one line in `.github/lint/requirements.txt` or
  `.github/quality/requirements.txt`: the version and the SHA-256 of its file on PyPI (the "Download files" page
  of that version shows it). Change both together. Dependabot does this by itself once `dependabot.yml` lists
  those two folders ([IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md), Phase 3).
- **A workflow that needs an exception to a rule:** add one entry to `.github/repo-maintenance.json` with the
  file, the rule and the reason in a sentence. The check refuses an exception without a reason and reports one
  that is no longer needed.
- **A new document or a renamed file:** nothing to do; `Internal links` reports what broke.
- **A new workflow:** follow "Rules for any new workflow" in
  [AUTOMATION-ARCHITECTURE.md](AUTOMATION-ARCHITECTURE.md) and add its row to
  [CAPABILITY-MATRIX.md](CAPABILITY-MATRIX.md) first.
- **A release:** [RELEASE-MANAGEMENT.md](RELEASE-MANAGEMENT.md). In short: add the version's section to
  `CHANGELOG.md`, open Actions, `Release (draft)`, **Run workflow** on `main` with the version (or push a tag such
  as `v0.4`), read the draft the workflow prepares, press **Publish release**.
  Nothing publishes by itself.

## 6. The same checks on a computer

```sh
python -B .github/scripts/check_links.py --repo FrankieBot/AirPilot-Windows-10-11
python -B -m unittest discover -s .github/scripts -p "test_*.py"
python -B .github/scripts/workflow_policy.py
python -B .github/scripts/repo_health.py --repo FrankieBot/AirPilot-Windows-10-11
```

The last command needs the GitHub CLI (`gh`) signed in. It only reads.

Product tests: the commands in [CLAUDE.md](../../CLAUDE.md), section 2.

## 7. Once a month (5 minutes)

Open Monday's `Repository health` summary: it lists failing workflows, old pull requests and branches, and the
alerts its token may read. Then the Security tab for the alerts it may not, and Billing (still $0). The full
calendar is in [MAINTENANCE-SCHEDULE.md](MAINTENANCE-SCHEDULE.md); the numbers worth writing down are in
[IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md), "Measures".
