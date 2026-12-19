# Security baseline

The controls this repository relies on, the state of each on 19 December 2026, and the evidence. A control whose
file exists but has never run from `main` is listed as pending, not as active.

This is the baseline for the repository and its automation. AirPilot's own safeguards (simulation-only tests,
localhost-only server, confirmation before an action, no capture by default) are product rules in
[CLAUDE.md](../../CLAUDE.md) and are not weakened by anything here.

## Layers

| Layer | Control | State | Evidence |
| --- | --- | --- | --- |
| Who can change `main` | Ruleset "Protect Main Branch": no direct push, no rewrite | ACTIVE AND VERIFIED | Ruleset 29756419, read through the API |
| | Required status checks | PARTIALLY IMPLEMENTED | The rule is on with an empty list; the checks are added after the merges |
| Secrets | Secret scanning | ACTIVE AND VERIFIED | Setting enabled; the alert list is ACCESS REQUIRED for an agent session |
| | Push protection | MISSING | Disabled. Free for public repositories: a maintainer's switch |
| | Secrets used by workflows | None | No workflow in this pull request reads a secret; each uses only its job's short-lived token |
| Code | CodeQL default setup | ACTIVE AND VERIFIED | Successful runs on every pull request |
| | Semgrep CE, new findings on a pull request | PENDING PULL REQUEST | PR 2; 10 of 10 runs passed |
| | Python that cannot run | PENDING PULL REQUEST | `Python correctness`, this pull request |
| Dependencies | Dependency graph | ACTIVE AND VERIFIED | The SBOM export answers |
| | Dependabot alerts | ACCESS REQUIRED | API answers 403; visible to the maintainer in the Security tab |
| | Dependency review on pull requests | PENDING PULL REQUEST | PR 2; passing since the graph was enabled |
| | Dependabot version updates | PENDING PULL REQUEST | PR 2; never read from `main` |
| Workflows | Syntax (actionlint), security audit (zizmor), house rules (policy gate) | PENDING PULL REQUEST | `Workflow checks`, this pull request |
| Supply chain | Actions pinned to a commit; tools pinned by version and SHA-256 | PENDING PULL REQUEST | Enforced by rule WP002; pins listed in [AUTOMATION-ARCHITECTURE.md](AUTOMATION-ARCHITECTURE.md) |
| | Release files with checksums, SBOM and build provenance | PENDING PULL REQUEST | `Release (draft)`; the signing step has never run |
| Reporting | Private vulnerability reporting | ACTIVE AND VERIFIED | `enabled: true` |
| | Security policy | PENDING PULL REQUEST | `SECURITY.md` in PR 2 |
| Visibility | Weekly health report | PENDING PULL REQUEST | `Repository health`, this pull request |

Not part of the baseline, by decision: Gitleaks (a third detector of what secret scanning and Semgrep already
look for), Trivy (no container, no infrastructure files, no third-party dependency to scan), OpenSSF Scorecard
(deferred). Reasons in [TOOL-EVALUATION.md](TOOL-EVALUATION.md).

## Workflow rules

`.github/scripts/workflow_policy.py` reads every file in `.github/workflows/` and fails the `Workflow checks` job
on any of these. It uses only the standard library and never contacts the network.

| Rule | A workflow fails when | Why |
| --- | --- | --- |
| WP000 | The file cannot be read safely: tabs, anchors, several documents, values spread over lines in brackets, no `on:` or `jobs:`, too large, a link instead of a file | A check that skips what it does not understand protects nothing |
| WP001 | It starts on `pull_request_target` | That event gives a pull request from a fork a token that can write |
| WP002 | An action is not pinned to a full commit SHA (a container image: to a digest) | A tag can be moved to different code after it was reviewed |
| WP003 | The workflow-level token is not empty or read-only, or a job asks for `write-all` | Write access belongs to the one job that needs it, by name |
| WP004 | A job has no `timeout-minutes` | A stuck job runs for six hours otherwise |
| WP005 | `continue-on-error` is on | It turns a failure into a green check |
| WP006 | `actions/checkout` runs without `persist-credentials: false` | The token would stay on disk for every later step |
| WP007 | It runs on pull requests without a `concurrency` group | Every push would start another full run |
| WP008 | A job runs on a self-hosted runner | Code from a pull request would run on a private machine |
| WP009 | An exception in the settings file no longer matches a violation | Stale exceptions hide the next real one |

**Exceptions.** One entry in `.github/repo-maintenance.json` waives one rule in one file and must carry a reason of
at least a sentence. WP000 and WP009 cannot be waived. The only exception today is `cla.yml` and WP001: the
contributor agreement check (PR 2) must comment on pull requests from forks, never checks out or runs their code,
and uses no secrets. zizmor has the matching entry in `.github/zizmor.yml`.

zizmor adds what a structural check cannot see, above all text from a pull request (a title, a branch name)
reaching a shell command. It runs offline.

## Trust rules

- A pull request from a fork is untrusted data: its code, title, description, comments and file names.
- Its code runs only in jobs with a read-only token and no secrets.
- Nothing downloaded at run time is executed before its SHA-256 matches a value written in the repository.
- No self-hosted runner. No job runs on the maintainer's computers or servers.
- No workflow calls an AI service. See [AI-AGENTS.md](AI-AGENTS.md).
- Names and text that come back from the GitHub API are escaped before they are printed in a report, so a branch
  name cannot mention a person or break a table.
- The health report prints how many alerts are open, by severity, tool and branch. It never prints the rule, the
  file or the line: the run summary of a public repository is public, and the details belong in the Security tab.
  To keep even the count private, remove `security-events: read` from `repo-health.yml`; the report then says
  "ACCESS REQUIRED" for alerts.

## What only the maintainer can do

Settings cannot be changed by automation or by an agent session, on purpose. The open ones, with exact steps in
[MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md):

1. Turn push protection on.
2. Remove the Copilot review rule from the ruleset (it needs a paid plan).
3. Check Billing for the AI scan, and decide.
4. Add the required checks after the merges ([QUALITY-GATES.md](QUALITY-GATES.md)).
5. Read the alert lists in the Security tab, starting with the three open high code scanning alerts.

## Limits

- Free security features depend on the repository staying public. If it became private under a personal account,
  code scanning, secret scanning and dependency review would stop being included, rulesets would need a paid
  plan and attestations would not be available ([SOURCES.md](SOURCES.md)).
- These controls reduce the chance of a bad change or a leaked credential. They do not review the product's
  design, and they are not a penetration test.
