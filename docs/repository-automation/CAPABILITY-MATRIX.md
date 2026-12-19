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
| Workflow files are valid and follow the repository's rules before they merge | `Workflow lint`, job `Workflow checks` (policy gate, actionlint, zizmor) | This PR | 1 check, only when a workflow or its configuration changes | **New** |
| Links between the repository's files resolve | `Links` (`check_links.py`) | This PR | 1 check with line annotations | **New** |
| Python that cannot run does not reach `main` | `Python lint`, job `Python correctness` (Ruff, 4 rule groups) | This PR | 1 check with line annotations, only when a `.py` file changes | **New** |
| Coverage, and drift between Windows Server and Ubuntu, reported and not enforced | `Weekly quality` | This PR | Job summary on Mondays | **New**; fold into `Tests` after PR 1 merges |
| The repository's state on one page | `Repository health` (`repo_health.py`) | This PR | Job summary and a 30-day artifact on Mondays; red only for a RED finding | **New** |
| Automation scripts keep working | `Repository scripts` | PR 2 | 1 check, only when a script changes | Retain; it also runs the link checker's tests |
| The demo file matches its generator | A test in `tests/test_layers.py` | On `main`; in CI with PR 1 | Part of `suites` | Retain |
| Contributors accept the agreement | CLA bot (`cla.yml`, `cla_check.py`) | PR 2 | 1 request comment, 1 record comment per signer, `CLA` status | Retain, unchanged |
| A newcomer learns what to do | The CLA bot's request, the PR template, `CONTRIBUTING.md` | PR 2 | The same single comment | Retain; no second bot |
| Issues arrive classified and complete | Issue forms (labels and required fields) | PR 2 and PR 3 | Label applied when the issue is created | Retain; no labeling bot |
| Security reports go to a private channel | Private vulnerability reporting, `SECURITY.md`, the forms' contact link | Active; PR 2 | GitHub advisory form | Retain |
| The right reviewer is asked | `CODEOWNERS` | PR 2 | Review request | Retain |
| Release notes | The version's section of `CHANGELOG.md`, copied by `Release (draft)` | This PR; `CHANGELOG.md` arrives with PR 2 | Text of the draft release | Changed: see below |
| A release is built the same way every time | `Release (draft)` (`release.yml`) | This PR | A draft release with the source archive, the demo, an SBOM, `SHA256SUMS` and a provenance attestation | **New**; publishing stays manual |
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
| JavaScript linting | Measured: 7 findings, none a defect; see [TOOL-EVALUATION.md](TOOL-EVALUATION.md) | A defect a linter would have caught reaches `main` |
| A minimum coverage percentage | No number is imposed: the weekly report shows the figure and the files behind it | The maintainer chooses a floor after several weeks of reports |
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

**Reviewdog, Ruff, ESLint, native annotations.** Ruff was first left out because its defect rules found nothing.
It is now added with four rule groups only (`E9`, `F63`, `F7`, `F82`: syntax errors, comparisons that are always
wrong, misplaced statements, undefined names). Most of this code is written with AI assistance, and those are the
mistakes that reach a branch unnoticed. No style or formatting rule is on, so no product file changes. ESLint's
recommended set found 7 items, none a defect, and would bring `node_modules` to a project without npm
dependencies: not added. Reviewdog only relays a linter's output; Ruff and the link checker print GitHub
annotations themselves.

**The policy gate, zizmor and Semgrep's `p/github-actions`.** Three readers of workflow files, kept with different
jobs and one acknowledged overlap. The policy gate (`workflow_policy.py`) enforces this repository's own rules,
including the ones no scanner has: a time limit on every job, a concurrency group, a written reason for each
exception. It needs only Python and stops on anything it cannot read. zizmor is the security audit: text from a
pull request reaching a shell, cache poisoning, credentials left on disk. Both report an unpinned action and a
`pull_request_target` trigger; that repeat is accepted because the gate still works where zizmor cannot be
installed. Semgrep's workflow rules now overlap with zizmor: at the four-week review, drop `p/github-actions` if
it has reported nothing zizmor missed.

**Labeler and custom classification.** Neither. Forms label issues at creation.

**First Interaction and the CLA bot.** Only the CLA bot. Both would comment on a newcomer's first pull request:
two notifications for one event.

**GitHub Script and Label Actions.** Neither. The only bot logic is `cla_check.py`: standard library, tested,
loaded from the default branch.

**PR-Prism and other review or duplicate detectors.** Deferred. Three sources already review pull requests today
(CodeQL, the AI scan, ECC Tools); the recommendation is fewer, not more.

**Release notes: `CHANGELOG.md`, GitHub-generated notes, Release Drafter.** One source: the version's section of
`CHANGELOG.md`, which the maintainer already writes and `Release (draft)` copies into the draft. The workflow
refuses a version that has no section. GitHub-generated notes list merged pull request titles and would be a
second, different text. Release Drafter would add a workflow that writes on every merge for the same result.

**CI tests and quality workflows.** One merge gate for product tests: `Tests` (PR 1). The scripts' tests run in the
existing `Repository scripts` workflow, which finds new `test_*.py` files by pattern. `Weekly quality` runs the
same suites once a week with coverage and is never a gate; when PR 1 is on `main`, its coverage step can move into
`Tests` and the weekly file can go. `Release (draft)` runs the suites again on the release commit on purpose: a
release is validated on the exact commit it ships.

**Issue forms and community automation.** The forms already classify and require the information; a bot that
asks for missing information would repeat them.

## Who may write on a pull request

Target, once the settings in [MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md) are applied:

| Writer | When | At most |
| --- | --- | --- |
| CLA bot | An outside contributor opens a pull request or accepts | 1 request and 1 record per signer |
| Dependabot | Its own pull requests | — |
| `Release (draft)` | The maintainer: **Run workflow** on `main` with a version, or a version tag | 1 draft release and 1 attestation; never on a pull request |
| Checks (tests, Semgrep, CodeQL, links…) | Every push | Status only, no comment |

Today ECC Tools writes there too (one comment, re-edited on every push), and the AI scan may post findings (none
so far). Each is a decision for the maintainer.
