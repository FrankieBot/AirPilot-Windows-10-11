# AirPilot repository governance

This is a companion to the contribution, security and license policies. It describes operating procedures, not new license terms or a change to repository permissions. English and Spanish reports are accepted.

## Intake and triage

Use the existing bug and feature forms when available, or the specialized forms in .github/ISSUE_TEMPLATE. The forms apply existing labels rather than create new labels. Security vulnerabilities belong in private advisories, never public issues. Do not share real desktop captures, credentials, private paths, account data or exploit details.

| Report | Existing labels / route | Action |
| --- | --- | --- |
| Bug, performance regression | bug | Reproduce with synthetic fixture; link regression test. |
| Windows compatibility | bug, windows-native | Check build, DPI, topology, focus and test ownership. |
| Feature, AI task, refactor | enhancement | Confirm scope, non-goals, acceptance criteria and rollback. |
| UI/UX | enhancement; accessibility when appropriate | Check keyboard, focus, scaling and cancellation. |
| Documentation | documentation | Verify against code and identify translated version. |
| QA | help wanted | Define cases, expected output and limits. |
| Dependencies or CI | dependencies, github-actions | Check provenance, least privilege, pinning and tests. |
| Vulnerability | private security advisory | Restrict disclosure; follow SECURITY.md when present. |

Maintainer workflow: review duplicates, validate safety, assign an existing label, request missing synthetic reproduction, set priority, link a PR, verify acceptance, then close with evidence. Mark duplicate or wontfix with a reason. Suggested priorities: P0 private security/consent incident; P1 core functionality blocked; P2 reproducible degradation; P3 improvement. These are triage guidance, not labels or response-time promises. Review open issues weekly when capacity permits. Do not auto-close stale issues: request an update and close only with a documented human decision. Do not automatically assign security labels to public reports that contain sensitive content.

## Pull requests and release gates

1. Create a focused branch from current main; link the issue when available. Never push directly to main.
2. Check concurrent PRs and preserve CLA, license and existing policies. Declare AI assistance and third-party sources. Never accept a CLA on another person's behalf.
3. Run simulated Python and Node suites (all current test files), regenerate the offline demo after UI changes, and report results or skips. No real accounts, sensors, screen captures or model calls in product tests.
4. Review all safety boundaries in AGENTS.md and CLAUDE.md, plus workflow permissions, secret handling and data retention.
5. Require maintainer review of material changes and resolve review threads. Follow actual ruleset and squash-merge policy. Do not use administrative bypasses or approve a PR on behalf of another person.
6. Record what changed, the verification level, and remaining risks before a release. A simulated test pass is not production readiness.
7. Rollback by a new revert PR based on main; re-run checks, restore the generated demo if affected, and never force-push history.

## Quality and security dashboard

During weekly review track open issues by priority, age of oldest unresolved issue, failing checks, dependency alerts and outstanding review threads. Record actual results rather than estimates. Suggested goal: all applicable checks pass before merge, zero unresolved high-severity security findings for release, and a documented disposition of each open P0/P1. No automated SLA or real-time monitoring is asserted.

## Integration notes (audit snapshot: 2026-12-17)

At the audit, main was protected by the active Protect Main Branch ruleset (ID 29756419): pull requests, squash merges, review thread resolution, non-fast-forward/deletion protection and CodeQL scanning requirements; no configured bypass actors. The returned required status check list was empty and the required approval count was zero. This document does not modify them.

Two pre-existing draft PRs were open:
- #1: monitor-target validation and simulated CI test matrix.
- #2: community files, CLA, license, CODEOWNERS, basic issue forms/config, PR template, Dependabot, Semgrep, dependency review and repository-script tests.

This companion PR intentionally adds only non-overlapping files. Review #1 and #2 independently. Both edit README.md, so reconcile any conflict explicitly and retain both intended changes. Merge order is a maintainer decision; update other branches from main after each merge and re-run checks. The full governance system depends on those PRs being accepted, not merely on this companion.

Before final activation, the maintainer should verify in repository settings:
- CodeQL default setup or an approved equivalent CodeQL workflow is actually configured and reporting to the rule; the existing Semgrep workflow alone does not satisfy a CodeQL-specific rule. Do not weaken the rule to get a green merge.
- Private vulnerability reporting is enabled. If not, enable it before advertising the advisory route; do not ask reporters to post publicly.
- Discussions was disabled at the audit, while #2's issue config links to Discussions. Enable Discussions or revise that link in a separate reviewed change before relying on it.
- Once CI runs successfully, consider making stable, always-run test/security checks required (verify exact check names; avoid path-filtered or skipped checks that could block all PRs). Keep solo-maintainer review feasibility in mind.
- Verify CLA bot behavior for owner, external contributor, and dependency-bot PRs; confirm private security reporting and the effective license with the maintainer. Do not make legal changes in this companion.
- Verify all issue forms on the default branch after merge. No forms or workflow runs were live-validated by this document.

## Acceptance checklist

- [ ] Existing main rules and PRs preserved; no direct push.
- [ ] Basic forms from #2 and specialized forms from this PR appear in the chooser.
- [ ] Existing labels are applied by the forms; duplicate and missing-info cases can be triaged.
- [ ] Security reports go to a functioning private channel, not public issues.
- [ ] AI tasks include explicit scope, acceptance criteria, simulation and rollback.
- [ ] Python/Node tests, including newly added test files, are green on the relevant CI matrix.
- [ ] A change to UI source regenerates the offline demo and remains device/network isolated in simulation.
- [ ] CLA/CodeQL/dependency and workflow checks report correctly; contributor and fork cases are reviewed.
- [ ] Maintainer can revert via PR and recover the previous behavior.
