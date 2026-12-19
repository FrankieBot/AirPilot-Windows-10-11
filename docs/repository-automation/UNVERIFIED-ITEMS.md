# Unverified items

What could not be verified on 17 December 2026 (items 17 to 21: on 19 December), why, and exactly how to verify
it. "Unknown" here never means
"missing". Verified facts are in [AUDIT.md](AUDIT.md); the maintainer's clicks are in
[MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md).

"Blocks readiness" means: blocks calling the repository's automation ready for outside contributors. It says
nothing about the product, which has its own validation path.

## A. Works only from `main`: untested until the pull requests merge

### 1. The CLA bot on a real pull request

- **Status:** PENDING PULL REQUEST (2). 35 simulated cases pass; it has never run.
- **Why:** `pull_request_target` and `issue_comment` workflows are taken from the default branch.
- **Impact:** A fault would leave outside pull requests without the request, or without the `CLA` status.
- **Verify:** After PR 2 merges, open the first Dependabot pull request: it must show a green `CLA` status and no
  comment from the bot. On the first outside pull request: exactly one request comment; after the contributor
  posts the sentence, one record comment and a green status; editing that comment adds nothing.
- **Needs:** PR 2 on `main`; a real outside or Dependabot pull request. No test issue or comment is required.
- **Next:** Do not make `CLA` a required check until both cases have been seen.
- **Blocks readiness:** Yes.

### 2. Semgrep full scan and SARIF upload

- **Status:** PENDING PULL REQUEST (2); the job has only ever been skipped.
- **Why:** It runs on pushes to `main`, on Mondays and by hand.
- **Impact:** Findings would not reach the Security tab. The pull request scan is unaffected.
- **Verify:** After the merge, open [Actions](https://github.com/FrankieBot/AirPilot-Windows-10-11/actions), run
  "Semgrep (full scan)" from the merge, then look for the tool "Semgrep" under Security, Code scanning.
- **Needs:** PR 2 on `main`.
- **Next:** Read the first result and triage it.
- **Blocks readiness:** No.

### 3. Dependabot reading its configuration

- **Status:** PENDING PULL REQUEST (2). Security updates are enabled as a setting.
- **Why:** `dependabot.yml` is read only from the default branch.
- **Impact:** A syntax problem would silently stop version updates.
- **Verify:** After the merge, open
  [Insights, Dependency graph, Dependabot](https://github.com/FrankieBot/AirPilot-Windows-10-11/network/updates):
  both entries (`github-actions`, `pip`) listed, last check without error.
- **Needs:** PR 2 on `main`.
- **Next:** Expect at most one grouped pull request per week.
- **Blocks readiness:** No.

### 4. Issue forms rendering

- **Status:** PENDING PULL REQUEST (2, 3). Structure and labels checked offline: no problem found.
- **Why:** GitHub renders forms only from the default branch.
- **Impact:** A form GitHub rejects is not offered; people would find a shorter list.
- **Verify:** Open [New issue](https://github.com/FrankieBot/AirPilot-Windows-10-11/issues/new/choose): 9 forms
  and the contact links appear; open each without submitting.
- **Needs:** PRs 2 and 3 on `main`. Do not submit a test issue.
- **Next:** —
- **Blocks readiness:** No.

### 5. First run from `main` of every workflow

- **Status:** CONFIGURED BUT NOT VERIFIED on `main`. `Tests`, `Semgrep (new findings)`, `Dependency review`
  and `Script tests` have passed on their own branches; `Links` and `Workflow lint` on this pull request.
- **Why:** Nothing has merged.
- **Impact:** Two pull requests can pass alone and fail together.
- **Verify:** After each merge, the newest runs in
  [Actions](https://github.com/FrankieBot/AirPilot-Windows-10-11/actions) for `main` are green. `Script tests`
  must report 85 cases once PR 2 and this pull request are both merged.
- **Needs:** The merges.
- **Next:** Then add the required checks.
- **Blocks readiness:** Yes, until seen once.

### 6. CodeQL analysing workflow files

- **Status:** UNKNOWN. Default setup lists JavaScript/TypeScript and Python; `actions` is absent, and `main` has
  no workflow file yet. GitHub's documentation did not settle whether default setup adds a language by itself.
- **Impact:** Low: Semgrep's workflow rules and actionlint cover workflow files.
- **Verify:** After the first merge with workflows, open
  [Advanced Security](https://github.com/FrankieBot/AirPilot-Windows-10-11/settings/security_analysis), CodeQL
  analysis, and read the language list. If "GitHub Actions" is offered and unticked, tick it.
- **Needs:** The maintainer (settings page).
- **Next:** Optional.
- **Blocks readiness:** No.

## B. Not readable from an agent session

Agent sessions can read the repository, not its settings pages, alerts or billing. These need the maintainer's
eyes; none needs a change to check.

### 7. Whether "AI Scan for pull requests" is charged

- **Status:** ACTIVE (3 runs). Cost UNKNOWN.
- **Why:** GitHub documents its usage under a "Code Security AI Credits" line, with credits included in Copilot
  plans used first and metered billing after; the account's plan and budget are not visible here.
- **Impact:** A possible charge, against the $0 requirement.
- **Verify:** Open [Billing](https://github.com/settings/billing), usage for this month, and look for
  "Code Security AI Credits". Then check that a $0 budget (stop usage when reached) exists for it.
- **Needs:** The maintainer.
- **Next:** If any amount appears or no budget protects it, turn the feature off
  ([MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md)).
- **Blocks readiness:** Yes, for the $0 requirement.

### 8. Whether the Copilot review rule has cost anything

- **Status:** CONFIGURED; no review has ever appeared on a pull request.
- **Why:** The account's Copilot plan is not visible. GitHub documents automatic reviews as a paid-plan feature
  charged in AI credits.
- **Impact:** Either the rule does nothing, or it spends credits on every push, drafts included.
- **Verify:** [Copilot settings](https://github.com/settings/copilot) for the plan; the same billing page for
  Copilot usage.
- **Needs:** The maintainer.
- **Next:** Remove the rule either way.
- **Blocks readiness:** Yes, for the $0 requirement.

### 9. Installed apps

- **Status:** PARTLY KNOWN: ECC Tools and the Claude app, seen through their activity.
- **Why:** The installations list needs administrator access.
- **Impact:** An unknown app could hold write access.
- **Verify:** [Installed GitHub Apps](https://github.com/FrankieBot/AirPilot-Windows-10-11/settings/installations).
- **Needs:** The maintainer.
- **Next:** Uninstall what is not recognised or not used.
- **Blocks readiness:** Yes.

### 10. Actions settings

- **Status:** UNKNOWN: default token permissions, approval of fork pull request runs, allowed actions.
- **Why:** The API answers 403.
- **Impact:** Limited: every workflow here sets its own permissions, so the default only matters for a workflow
  that forgets to. The approval setting decides whether a newcomer's first pull request waits for a click before
  CI runs.
- **Verify:** [Actions settings](https://github.com/FrankieBot/AirPilot-Windows-10-11/settings/actions).
  Expected: "Read repository contents and packages permissions"; "Allow GitHub Actions to create and approve
  pull requests" unticked; approval required for first-time contributors.
- **Needs:** The maintainer.
- **Next:** Set them as expected.
- **Blocks readiness:** Yes.

### 11. Alert counts

- **Status:** Code scanning: **3 open alerts, all of high severity** (counted by the health report on GitHub,
  19 December 2026, 00:59 UTC). What they are: ACCESS REQUIRED. Dependabot and secret scanning alerts: ACCESS
  REQUIRED.
- **Why:** The API answers 403 to an agent session for all three lists, and to the workflow's token for two.
- **Impact:** Three serious findings are waiting for a decision. Others may be waiting unseen.
- **Verify:** The [Security tab](https://github.com/FrankieBot/AirPilot-Windows-10-11/security).
- **Needs:** The maintainer.
- **Next:** Record the three numbers as the baseline in [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md).
- **Blocks readiness:** Yes. Three high alerts are open.

### 12. Saved replies and Projects

- **Status:** UNKNOWN. Both belong to the account.
- **Impact:** None on automation.
- **Verify:** [Saved replies](https://github.com/settings/replies); the Projects tab of the repository.
- **Needs:** The maintainer.
- **Next:** Optional. Texts worth saving are the answers in PR 3's `docs/Governance.md`.
- **Blocks readiness:** No.

### 13. The earlier audit's "three security and quality indicators"

- **Status:** NOT IDENTIFIABLE. The three GitHub-side mechanisms found are CodeQL, the AI scan and the Copilot
  review rule; whether those are the three the earlier audit saw cannot be confirmed.
- **Verify:** Compare with what the pull request page shows under its checks.
- **Blocks readiness:** No.

### 14. Maintenance status of some rejected tools

- **Status:** NOT VERIFIED for projects that publish only on GitHub.
- **Why:** Release dates were read from PyPI and npm; GitHub pages of other owners are outside this session's
  reach.
- **Impact:** None: none of those tools was selected.
- **Verify:** Each project's releases page, before reconsidering it.
- **Blocks readiness:** No.

## C. Outside this work

### 15. AirPilot on Windows 10 and 11

- **Status:** NOT VERIFIED here. CI runs on Windows Server and Ubuntu.
- **Impact:** The product's, not the automation's.
- **Verify:** Authorized sessions on real hardware, as the product documentation describes
  ([Verificacion.md](../Verificacion.md)).
- **Blocks readiness:** Of the product, yes. Of the repository automation, no.

### 16. Legal review of the license and the contributor agreement

- **Status:** NOT VERIFIABLE by an audit of the repository. The PolyForm texts in PR 2 are the official ones,
  unchanged; `CLA.md`, `COMMERCIAL.md` and the license index are the project's own wording.
- **Impact:** How the terms hold against a large company is a lawyer's question, not a tooling one.
- **Verify:** The maintainer's own records.
- **Needs:** The maintainer's decision.
- **Blocks readiness:** Not of the repository automation.

### 17. The release workflow's last job

- **Status:** PENDING PULL REQUEST (this one). The suites and the packaging steps run as a rehearsal on the pull
  request. The last job, which signs the attestation and creates the draft release, has never run.
- **Why:** It starts only for a real release (a manual run from `main` that names a version, or a pushed version
  tag), and that creates a draft release in a public repository. Not authorized as a test.
- **Impact:** A fault would show up at the first real release as a failed job. Nothing would be published, because
  the workflow stops at a draft either way.
- **Verify:** At the first release, follow [RELEASE-MANAGEMENT.md](RELEASE-MANAGEMENT.md). The draft must list four
  files; `gh attestation verify <file> --repo FrankieBot/AirPilot-Windows-10-11` must succeed for each.
- **Needs:** `release.yml` and `CHANGELOG.md` on `main`; the maintainer starting the release.
- **Blocks readiness:** Of the first release, yes. Of day-to-day automation, no.

### 18. The scheduled runs of `Repository health` and `Weekly quality`

- **Status:** PENDING PULL REQUEST (this one). Both run on the pull request; a schedule starts only from the
  default branch.
- **Why:** GitHub reads `schedule:` from `main` only.
- **Impact:** Low. A fault means a missing weekly summary.
- **Verify:** The Monday after the merge, both runs appear in Actions. GitHub pauses schedules in a public
  repository after 60 days without activity; the health report flags that state when it sees it.
- **Blocks readiness:** No.

### 19. Which alerts the health report may read inside Actions

- **Status:** ACTIVE AND VERIFIED on GitHub, 19 December 2026. With `security-events: read` the workflow's token
  reads the code scanning list. The Dependabot and secret scanning lists answer 403, and the repository's
  security settings are not returned to it.
- **Impact:** None on safety: an unreadable list is printed as "ACCESS REQUIRED", never as zero. Inside Actions
  the report cannot check push protection; the maintainer's monthly look at the settings page covers it.
- **Verify:** The "Security" section of any run's summary.
- **Blocks readiness:** No.

### 20. Coverage figures on Windows Server

- **Status:** NOT VERIFIED when this file was written. The 71 % and 87.6 % baseline is from Linux.
- **Verify:** The `Suites with coverage (windows-latest)` summary of the first run.
- **Blocks readiness:** No. It is a pass on a server image, not on Windows 10 or 11.

### 21. AirPilot on real Windows 10 and Windows 11

- **Status:** NOT VERIFIED by anything in this folder, and no workflow here can verify it.
- **Why:** GitHub's `windows-latest` runner is Windows Server, has no physical monitors, camera or microphone,
  and the project's tests are simulated by rule.
- **Verify:** Authorized sessions on real hardware ([Verificacion.md](../Verificacion.md)).
- **Blocks readiness:** Of the product, yes.

## D. Waiting for the maintainer's approval

Nothing below was done. Steps are in [MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md).

| Decision | Recommended |
| --- | --- |
| Push protection | Turn on |
| Copilot review rule in the ruleset | Remove |
| AI Scan for pull requests | Check billing; turn off unless it is free |
| ECC Tools app | Uninstall |
| Discussions | Turn on, or have the links removed from PR 2 |
| Description and `open-source` topic | Reword to "source-available" |
| Merging PRs 2, 1, 5, 3 and this one; closing PR 4 | Order in [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md) |
| Required status checks | Add after the merges |
| First release: starting `Release (draft)` with a version | When a version is ready; [RELEASE-MANAGEMENT.md](RELEASE-MANAGEMENT.md) |
| Browser tests of the demo (a new dependency) | Decide after the pending pull requests merge |
| A Windows installer, and with it a build and install test | A product decision, not a tooling one |
| OpenSSF Scorecard | Revisit after the first release |
| AI help for triage or a weekly briefing | Keep on demand: [AI-AGENTS.md](AI-AGENTS.md) |
