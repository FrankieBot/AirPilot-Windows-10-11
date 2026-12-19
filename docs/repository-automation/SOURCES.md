# Sources

The official pages behind the claims in this folder about plans, prices and limits. Each was read on the date
shown. These things change: check the page again before relying on a number.

Only pages that were actually read are listed. Where a claim rests on something else, the last section says so.

## GitHub

| Page | Read | Used for |
| --- | --- | --- |
| [About rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets) | 18 Dec 2026 | Rulesets are available in public repositories on the Free plan; private repositories need a paid plan |
| [GitHub security features](https://docs.github.com/en/code-security/getting-started/github-security-features) | 18 Dec 2026 | Secret scanning, push protection, code scanning and dependency review are available for public repositories by default; Dependabot and the dependency graph on all plans |
| [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) | 18 Dec 2026 | Standard GitHub-hosted runners are free in public repositories; the per-minute prices for Linux and Windows runners; usage stops at the included amount when no payment method is on file |
| [GitHub-hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) | 18 Dec 2026 | Runner sizes, and that the Windows runners are Windows Server images, which is why a Windows job is not Windows 10 or 11 evidence |
| [Using artifact attestations](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations) | 18 Dec 2026 | Attestations are available for public repositories on the Free plan; the three permissions the signing job needs |
| [REST API: software bill of materials](https://docs.github.com/en/rest/dependency-graph/sboms) | 19 Dec 2026 | The SBOM export used by the release workflow. The older single-request export is marked deprecated in its response headers; the workflow uses the request-then-fetch form |
| [Events that trigger workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) | 18 Dec 2026 | The warning about running untrusted code on `pull_request_target`, behind rule WP001 |
| [AI-powered security detections](https://docs.github.com/en/code-security/concepts/code-scanning/ai-powered-security-detections) | 17 Dec 2026 | "AI Scan for pull requests" is billed through AI credits |

## Anthropic

| Page | Read | Used for |
| --- | --- | --- |
| [Claude Code GitHub Actions](https://code.claude.com/docs/en/github-actions) | 18 Dec 2026 | Running Claude Code in Actions needs an API key or a subscription token stored as a secret, and the Claude GitHub App. Secrets are withheld from fork pull requests in public repositories. Scheduled workflows run from the default branch and stop in a public repository after 60 days without activity |

## Tools

Versions and checksums were taken from each project's own release channel and are recorded in
[AUTOMATION-ARCHITECTURE.md](AUTOMATION-ARCHITECTURE.md). Commit pins for actions were resolved with
`git ls-remote` against the action's repository.

| Tool | Where it comes from |
| --- | --- |
| actionlint | Release archive from [rhysd/actionlint](https://github.com/rhysd/actionlint/releases), verified by SHA-256 |
| zizmor | Wheel from PyPI, project [zizmorcore/zizmor](https://github.com/zizmorcore/zizmor), installed with `--require-hashes` |
| Ruff | Wheel from PyPI, project [astral-sh/ruff](https://github.com/astral-sh/ruff), installed with `--require-hashes` |
| Coverage.py | Wheel from PyPI, project [nedbat/coveragepy](https://github.com/nedbat/coveragepy), installed with `--require-hashes` |

## Observed, not read

These rest on what the repository itself returned, which is stronger evidence than a document:

- The state of the ruleset, security settings, workflows, runs and pull requests: read through the GitHub API on
  18 and 19 December 2026 ([AUDIT.md](AUDIT.md)).
- The SBOM export's behaviour: one real request against this repository on 19 December 2026
  ([QA-REPORT.md](QA-REPORT.md)).
- The runner images: the job logs of 19 December 2026 name `ubuntu-26.04` for `ubuntu-latest` and
  `windows-2025-vs2026`, Microsoft Windows Server 2025, for `windows-latest`.
- Everything about what the scripts and workflows do: their own tests and runs ([QA-REPORT.md](QA-REPORT.md)).

## Not verified against a source

- The 60-day rule for scheduled workflows is quoted from Anthropic's page above. GitHub's own section on the
  `schedule` event was not read.
- The time window in which GitHub can restore a deleted repository.
- Whether artifact storage in a public repository counts against any quota. The amounts here are a few hundred
  kilobytes, so it was not pursued.
- Pricing of services that were rejected without being tried ([TOOL-EVALUATION.md](TOOL-EVALUATION.md)).
