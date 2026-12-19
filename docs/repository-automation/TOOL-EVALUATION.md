# Tool evaluation

Every candidate, checked on 17 December 2026 and reviewed again on 19 December 2026 against the maintainer's
second brief (security first, then reliability and automation, at $0). The requirement is $0: no subscription, no paid API, no credits, no
trial, nothing that later forces a plan. Licenses were read from each project's own `LICENSE` file; versions and
dates from PyPI and npm; GitHub features from docs.github.com. "Not verified" means exactly that.

**Selected: 8 new pieces.** Two programs written for this repository's first round (actionlint's job, and a link
checker), and in the second round a policy gate and a health report written here plus zizmor, Ruff, Coverage.py
and GitHub's attestation action. **Kept: what the pending pull requests already bring.** Everything else is
rejected or deferred, with the reason. Three first-round decisions were reversed (zizmor, Ruff, Coverage.py);
each row says why.

AirPilot's proposed license is source-available, not open source. No tool below is free only "for open source":
each is free for any public repository or is plain open-source software run on GitHub's free hosted runners.

## Kept (already active or already in a pending pull request)

| Tool | License | Cost here | Note |
| --- | --- | --- | --- |
| GitHub Actions, hosted runners | GitHub service | Free for public repositories | Standard runners only |
| [CodeQL](https://github.com/github/codeql-action) default setup | MIT (action); GitHub service | Free for public repositories | Active. Default setup means no workflow file to maintain: do not add an advanced one |
| GitHub secret scanning | GitHub service | Free for public repositories | Active |
| GitHub push protection | GitHub service | Free for public repositories | **Off: turn it on** ([MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md)) |
| Dependabot alerts, security and version updates | GitHub service | Free | Configuration in PR 2 |
| [Dependency review](https://github.com/actions/dependency-review-action) | MIT | Free for public repositories | PR 2, v5.0.1 |
| [Semgrep CE](https://github.com/semgrep/semgrep) | LGPL-2.1 (engine) | Free; no account or token | PR 2, 1.189.0 (released 9 December 2026). Its rule packs carry the Semgrep Rules License: royalty-free "only for your own internal business purposes", no redistribution. Scanning this repository is that use; do not copy the rules into it |
| Custom CLA bot | The repository's own | Free | PR 2, which records why no third-party action is used |

## Selected in this pull request

| Tool | License | Cost | Why |
| --- | --- | --- | --- |
| [actionlint](https://github.com/rhysd/actionlint) 1.7.12 | MIT | Free | The only check of workflow *correctness*. A workflow that starts on `pull_request_target`, `issue_comment` or a schedule runs only from `main`, so its mistakes are invisible before the merge. One static binary, checked by SHA-256, read-only job, runs only when a workflow changes |
| `check_links.py` (written here) | The repository's own | Free | 458 internal links exist once the pending pull requests merge, across 41 files, 10 of them translated READMEs. Standard library, no network, 50 tests |
| `workflow_policy.py` (written here) | The repository's own | Free | Turns the workflow rules from a list people must remember into a check. Standard library, no network, 30 tests. It refuses what it cannot read |
| `repo_health.py` (written here) | The repository's own | Free | One page a week instead of five tabs: failing workflows, old pull requests and branches, alerts, rules. Fixed rules, no AI, read-only token, 37 tests |
| [zizmor](https://github.com/zizmorcore/zizmor) 1.33.1 | MIT | Free | **Reversed from "used once".** It is the specialist for workflow security and found a real mistake in this work's own release workflow that neither actionlint nor the policy gate could see. Installed from PyPI with a pinned hash; runs offline, read-only, only when a workflow changes |
| [Ruff](https://github.com/astral-sh/ruff) 0.17.8 | MIT | Free | **Reversed from "not added".** Four rule groups that mean "this cannot run" and nothing about style. 0 findings today, so it costs no change, and it guards code written with AI assistance. Its formatter is **not** used: it would rewrite 17 files for style only |
| [Coverage.py](https://github.com/nedbat/coveragepy) 7.18.0 | Apache-2.0 | Free | **Reversed from "deferred".** Report only, weekly, no minimum. JavaScript uses Node's built-in flag, no dependency |
| [actions/attest-build-provenance](https://github.com/actions/attest-build-provenance) | MIT; GitHub service | Free for public repositories | Signs where and from which commit the release files were built. Runs only for a real release |

## Rejected or deferred

| Tool | License | Free? | Decision | Reason |
| --- | --- | --- | --- | --- |
| [Lychee](https://github.com/lycheeverse/lychee-action) | MIT or Apache-2.0 | Yes | Not selected | Could check most internal links with flags. It adds a third-party action and a binary download per run, does not map this repository's own `blob/main/…` addresses to files without extra configuration, and checking outside sites fails at random on rate limits. Trade-off accepted: the custom script is code to maintain |
| [Trivy](https://github.com/aquasecurity/trivy) | Apache-2.0 | Yes | Rejected here | AirPilot ships no container image, no infrastructure files and no third-party dependency: nothing for it to scan that Dependabot, dependency review and CodeQL do not already cover |
| [Playwright](https://github.com/microsoft/playwright) | Apache-2.0 | Yes | Deferred: needs approval | It would test the demo in a real browser, the one journey unit tests cannot reach. It adds an npm dependency and browser downloads to a project that has none, which the project rules reserve for the maintainer |
| [Gitleaks](https://github.com/gitleaks/gitleaks) | MIT (tool). Its GitHub Action has its own EULA and asks organization accounts for a license key | Tool yes | Rejected | Third detector of the same thing after GitHub secret scanning and Semgrep `p/secrets` |
| [OSV-Scanner](https://github.com/google/osv-scanner) | Apache-2.0 | Yes | Rejected | The product has no third-party dependency to scan. The one pinned tool is covered by Dependabot and dependency review |
| [OpenSSF Scorecard](https://github.com/ossf/scorecard-action) | Apache-2.0 | Yes, public repositories | Deferred | It scores reviews by a second person, release signing, fuzzing and project age. A new single-maintainer repository scores low by design; the result would be a public number and a list of alerts with no action. Revisit at the first release |
| Ruff's formatter and style rules | MIT | Yes | Rejected | Would rewrite 17 product files for style only. The correctness rules are selected above |
| [ESLint](https://github.com/eslint/eslint) | MIT | Yes | Not added | Measured: 7 findings, none a defect. It would bring a `package.json` and `node_modules` to a project that has no npm dependency |
| [Reviewdog](https://github.com/reviewdog/reviewdog) | MIT | Yes | Rejected | It relays linter output; there is none to relay |
| [Markdownlint](https://github.com/DavidAnson/markdownlint) | MIT | Yes | Rejected | Style only |
| A coverage service (Codecov, Coveralls) | Commercial, free tiers | Not needed | Rejected | The weekly job summary shows the same table with no account, token or upload |
| [actions/labeler](https://github.com/actions/labeler) | MIT | Yes | Deferred | No outside pull requests. Labeling fork pull requests needs a privileged workflow: not worth it for a label |
| [actions/first-interaction](https://github.com/actions/first-interaction) | MIT | Yes | Rejected | The CLA bot already writes to a newcomer's first pull request |
| [actions/github-script](https://github.com/actions/github-script) | MIT | Yes | Not needed | No inline scripting to host |
| [actions/stale](https://github.com/actions/stale) | MIT | Yes | Rejected | 0 issues; automatic closing is excluded |
| [dessant/label-actions](https://github.com/dessant/label-actions), [dessant/support-requests](https://github.com/dessant/support-requests) | MIT | Yes | Rejected | Comment-and-close automation with nothing to act on |
| [duplicate-issue-detector](https://github.com/rkneela0912/duplicate-issue-detector) | MIT | Yes | Rejected | 2 stars, 5 commits, no release, method undocumented |
| [pr-conflict-detector](https://github.com/github-community-projects/pr-conflict-detector) | MIT | Yes | Rejected | Built for organizations; needs a stored token; opens report issues. GitHub already marks a conflicting pull request |
| [Release Drafter](https://github.com/release-drafter/release-drafter) | ISC | Yes | Rejected | The draft's text comes from the version's section of `CHANGELOG.md`; a second generated text would compete with it |
| [PR-Prism](https://github.com/StressTestor/pr-prism) | MIT | Software yes | Deferred | A command-line tool that needs an embeddings model and a language model (local, or a cloud provider's free tier) plus a personal token. Nothing to triage yet |
| [Ollama](https://github.com/ollama/ollama) | MIT | Software yes | Deferred | Needs the maintainer's own hardware: several GB of disk per model, RAM or a GPU, and its electricity. GitHub's hosted runners are not a place to run a language model per pull request. Downloading models needs the maintainer's approval |
| [pr-reviewer-action](https://github.com/misospace/pr-reviewer-action) | **Unclear**: its `LICENSE` file is AGPL-3.0 while its page says MIT | Needs a model endpoint and an API key stored as a secret | Rejected | License conflict, a secret, and an outside model service |
| CodeRabbit, Sourcery, paid Copilot features | Commercial | No | Excluded | By the requirement |

Maintenance status was not verified for projects that publish only on GitHub (no registry date to read).

## GitHub features that need the maintainer's decision

| Feature | State | Finding |
| --- | --- | --- |
| Copilot code review (ruleset rule) | Configured; never ran | GitHub documents it for paid Copilot plans, charged in AI credits per review. **Incompatible with $0: remove the rule** |
| AI Scan for pull requests | Active; 3 runs | GitHub documents its usage under a "Code Security AI Credits" billing line. Whether this account is charged is **not verified**: see [UNVERIFIED-ITEMS.md](UNVERIFIED-ITEMS.md) |
| ECC Tools app | Installed; comments on every pull request | A third-party hosted service with write access to contents, issues and pull requests; free plan for public repositories, paid plans otherwise. Nothing depends on it. **Recommended: uninstall** |
| Discussions | Off | Free. PR 2 links to it. Turn it on, or remove the links |
| Projects, saved replies | Not readable | Free, manual, optional. No automation needed at this size |
| GitHub-generated release notes | Not used | Free. Superseded: the draft release takes its text from `CHANGELOG.md` |
| Artifact attestations | Not used yet | Free for public repositories on every current plan; private repositories need GitHub Enterprise Cloud |
