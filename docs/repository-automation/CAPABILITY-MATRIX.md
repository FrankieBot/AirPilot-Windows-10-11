# Capability matrix

Rule: **one job, one owner.** Each row names the single automation that answers for a responsibility. A second
tool is admitted only where it covers something the owner cannot, and that reason is written down.

Triggers, token permissions, files and dependencies of each workflow are in
[AUTOMATION-ARCHITECTURE.md](AUTOMATION-ARCHITECTURE.md). "Arrives with" says where the owner is today:
[AUDIT.md](AUDIT.md) explains why almost nothing is on `main` yet.

## Owners

| Responsibility | Owner | Arrives with | How it speaks | Decision |
| --- | --- | --- | --- | --- |
| Nobody pushes to `main` directly or rewrites it | Ruleset "Protect Main Branch" | Active | GitHub refuses the push | Retain |
| Tests pass before a merge | `Tests` workflow (`suites`) | PR 1 | 4 checks | Retain; make required after it is on `main` |
| Vulnerable code, as a merge gate | CodeQL default setup | Active | Check, alerts in the Security tab | Retain: it is the ruleset's gate |
| New risky patterns in a pull request; unsafe workflow patterns | Semgrep CE | PR 2 | 1 check; SARIF from `main` | Retain: see "Semgrep and CodeQL" |
| Credentials that reach the repository | GitHub secret scanning and push protection | Active; push protection **off** | Alert to the maintainer; push refused | Retain; turn push protection on |
| Known-vulnerable dependencies | Dependabot alerts and security updates | Active (setting) | Alert; pull request | Retain |
| A pull request adds a vulnerable dependency | `Dependency review` | PR 2 | 1 check | Retain |
| Pinned actions and pinned tools stay current | Dependabot version updates | PR 2 | Weekly grouped pull request | Retain |
| Workflow files are valid before they merge | `Workflow lint` (actionlint) | This PR | 1 check, only when a workflow changes | **New** |
| Links between the repository's files resolve | `Links` (`check_links.py`) | This PR | 1 check with line annotations | **New** |
| Automation scripts keep working | `Repository scripts` | PR 2 | 1 check, only when a script changes | Retain; it also runs the link checker's tests |
| The demo file matches its generator | A test in `tests/test_layers.py` | On `main`; in CI with PR 1 | Part of `suites` | Retain |
| Contributors accept the agreement | CLA bot (`cla.yml`, `cla_check.py`) | PR 2 | 1 request comment, 1 record comment per signer, `CLA` status | Retain, unchanged |
| A newcomer learns what to do | The CLA bot's request, the PR template, `CONTRIBUTING.md` | PR 2 | The same single comment | Retain; no second bot |
| Issues arrive classified and complete | Issue forms (labels and required fields) | PR 2 and PR 3 | Label applied when the issue is created | Retain; no labeling bot |
| Security reports go to a private channel | Private vulnerability reporting, `SECURITY.md`, the forms' contact link | Active; PR 2 | GitHub advisory form | Retain |
| The right reviewer is asked | `CODEOWNERS` | PR 2 | Review request | Retain |
| Release notes | GitHub-generated release notes | Nothing to install | Draft text when a release is created | Chosen; see below |
| Change history | `CHANGELOG.md`, written by hand | PR 2 | — | Retain |
| Rules for coding agents | `AGENTS.md` | PR 3 | — | Retain as the single source; `CLAUDE.md` stays the continuity guide |
| Triage procedure | `docs/Governance.md` | PR 3 | — | Retain |

## Deliberately without an owner

| Responsibility | Why nobody owns it yet | Revisit when |
| --- | --- | --- |
| Labels on pull requests | 0 outside pull requests; Dependabot labels its own | Outside pull requests arrive regularly |
| Duplicate issues and pull requests | 0 issues | The maintainer closes duplicates by hand more than a few times a month |
| Stale issues | 0 issues; the proposed runbook forbids automatic closing | Open issues pass a number the maintainer cannot scan |
| Conflicts between open pull requests | GitHub already marks a conflicting pull request | Several outside pull requests are open at once |
| Python and JavaScript linting | Measured: no defect found; see [TOOL-EVALUATION.md](TOOL-EVALUATION.md) | A defect a linter would have caught reaches `main` |
| Coverage in CI | Baseline measured once; it belongs inside `Tests`, which another pull request owns | PR 1 is merged |
| Markdown style | Cosmetic only | — |
| Security posture score | See Scorecard in [TOOL-EVALUATION.md](TOOL-EVALUATION.md) | The repository has merged history and releases |
| AI review, summaries, semantic duplicates | Needs model infrastructure; nothing to triage yet | Traffic justifies it |

## Overlaps examined

**Semgrep and CodeQL.** Both stay, with different jobs. CodeQL is the gate the ruleset enforces, runs without
any file in the repository and follows data flow. Semgrep reports only what a pull request introduces, in about
30 seconds, and is the only one that covers workflow files and secret-like strings in the diff. Cost of keeping
both: the same defect can appear twice in the Security tab, once per tool. Review after four weeks on `main`
with the measure in [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md): if Semgrep has reported nothing CodeQL
missed, drop its `p/default` rules and keep the workflow and secret rules.

**Semgrep secret rules, GitHub secret scanning, Gitleaks.** Owner: GitHub secret scanning with push protection,
because it recognises provider tokens and stops them before they are stored. Semgrep's `p/secrets` stays because
it costs nothing extra inside a scan that already runs and flags generic patterns during review. Gitleaks would
be a third detector of the same thing: rejected.

**Reviewdog, Ruff, ESLint, native annotations.** None added. Ruff's defect rules (`F`, `E9`) found nothing.
ESLint's recommended set found 7 items, none a defect. Reviewdog only relays a linter's output, so it has
nothing to relay. GitHub's own annotations are used where they help: the link checker prints them.

**Labeler and custom classification.** Neither. Forms label issues at creation.

**First Interaction and the CLA bot.** Only the CLA bot. Both would comment on a newcomer's first pull request:
two notifications for one event.

**GitHub Script and Label Actions.** Neither. The only bot logic is `cla_check.py`: standard library, tested,
loaded from the default branch.

**PR-Prism and other review or duplicate detectors.** Deferred. Three sources already review pull requests today
(CodeQL, the AI scan, ECC Tools); the recommendation is fewer, not more.

**GitHub-generated release notes and Release Drafter.** GitHub-generated notes: no workflow, no write token, no
file until the first release. Release Drafter would add a workflow with `contents: write` for the same result.

**CI tests and quality workflows.** No second test runner. The link checker's tests run in the existing
`Repository scripts` workflow; coverage, if adopted, is a flag inside `Tests`.

**Issue forms and community automation.** The forms already classify and require the information; a bot that
asks for missing information would repeat them.

## Who may write on a pull request

Target, once the settings in [MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md) are applied:

| Writer | When | At most |
| --- | --- | --- |
| CLA bot | An outside contributor opens a pull request or accepts | 1 request and 1 record per signer |
| Dependabot | Its own pull requests | — |
| Checks (tests, Semgrep, CodeQL, links…) | Every push | Status only, no comment |

Today ECC Tools writes there too (one comment, re-edited on every push), and the AI scan may post findings (none
so far). Each is a decision for the maintainer.
