# Executive summary

State of the repository's automation on 19 December 2026. One page; details are linked.

## Bottom line

**Status: RED.** The health report's first run on GitHub (19 December 2026, 00:59 UTC) counted **three open
code scanning alerts of high severity**. An agent session cannot read them: the maintainer has to open the
Security tab and decide. Apart from that, the repository is protected against the worst accidents today (no
direct push to `main`, no history rewrite, secret scanning and CodeQL on). Everything else that makes it
maintainable by one person is written and tested but sits in **six draft pull requests that have not been
merged**. Until they are, `main` has no tests, no dependency updates and no scheduled reports of its own.

Nothing here costs money, and nothing was merged, published or changed in settings.

## What is in place, and how sure that is

| Area | State | Evidence |
| --- | --- | --- |
| `main` cannot be pushed to or rewritten | Active | Ruleset read through the API |
| Secret scanning, CodeQL, dependency graph | Active | Settings and successful runs |
| Tests on every pull request, Ubuntu and Windows Server | Waiting in PR 1 | 4 of 4 runs passed |
| Semgrep, dependency review, Dependabot, security policy, contributor agreement | Waiting in PR 2 | Semgrep 10 of 10; dependency review passing since the dependency graph was enabled |
| Link check, workflow checks, Python correctness lint | Waiting in this pull request | Passed on GitHub: 4, 13 and 7 seconds |
| Weekly coverage report and weekly health report | Waiting in this pull request | Both ran once on the pull request; scheduled runs start only after the merge |
| Draft release with checksums, SBOM and build provenance | Waiting in this pull request | Rehearsal passed on GitHub; the job that creates a draft has never run |

Full classification: [AUDIT.md](AUDIT.md). What was tested: [QA-REPORT.md](QA-REPORT.md).

## Problems that need attention

1. **Three open code scanning alerts of high severity.** Counted by the health report; their rule, file and
   branch are visible only in the [Security tab](https://github.com/FrankieBot/AirPilot-Windows-10-11/security/code-scanning).
   Each one is either a defect to fix or a false alarm to dismiss with a reason. Until then the report stays RED.
2. **Push protection is off.** A credential pasted by mistake would be accepted and only reported afterwards.
   Free, one switch.
3. **Nothing is required before a merge.** The rule exists with an empty list. It can only be filled after the
   pull requests are merged and their checks have run from `main`.
4. **A possible charge nobody has checked.** "AI Scan for pull requests" is on and is documented by GitHub as
   billed through AI credits. Only the Billing page shows whether it costs anything.
5. **A rule that cannot work.** The ruleset asks for an automatic Copilot review, which needs a paid plan. It has
   never produced one.
6. **Overlapping pull requests.** PR 3 and PR 4 carry the same forms and conflict with PR 2.

## Decisions for the maintainer

| Decision | Recommendation | If nothing is done |
| --- | --- | --- |
| Review the three high code scanning alerts | Today: fix or dismiss each with a reason | An exploitable defect may stay in a public repository |
| Turn push protection on | Yes, now | A leaked credential is caught after the fact |
| Check Billing for the AI scan | Look once; switch it off if it bills | An unknown charge may continue |
| Remove the Copilot review rule | Yes | Harmless but misleading |
| Merge order | Settings, PR 2, PR 5 into PR 1's branch, PR 1, PR 3, close PR 4, this one | `main` stays without tests and updates |
| Required checks | Add them after the merges | Pull requests can merge with failing tests |
| Third-party app with write access (ECC Tools) | Review whether it is still wanted | It keeps commenting on every pull request |

Exact clicks: [MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md). Order and reasons:
[IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md).

## Cost

$0 for everything added: public repository, free runners, open-source tools, no service account, no AI call.
About 15 more job-minutes a month from the scheduled runs. The one unknown is item 4 above.
[COST-OPTIMIZATION.md](COST-OPTIMIZATION.md)

## After the merges: what the routine looks like

Five minutes on Monday: read the health report's GREEN, AMBER or RED line and the coverage summary. Fifteen
minutes a month in the Security and Billing pages. A release is one form in the Actions tab and one click on
Publish. [MAINTENANCE-SCHEDULE.md](MAINTENANCE-SCHEDULE.md)

## What this does not show

- **Nothing here validates AirPilot on Windows 10 or 11.** The Windows jobs run on a Windows Server image, and
  every test is simulated.
- Billing, installed apps, Actions settings and the content of every alert are visible only to the maintainer.
  The health report shows how many code scanning alerts are open, never what they are.
- Scheduled runs, the contributor agreement bot, Dependabot and the release draft have not run from `main`.

The complete list, with how to close each item: [UNVERIFIED-ITEMS.md](UNVERIFIED-ITEMS.md).

## Readiness

The automation is ready to merge in the proposed order. The repository is **not** yet in its intended state:
that needs the merges, the five settings above and one month of scheduled runs to replace estimates with
measurements.
