# QA report

What was run for this work on 17 December 2026, and for
[the second round](#second-round-18-and-19-december-2026) on 18 and 19 December, with the command and the real
result. Each result carries one of these labels, and they are not interchangeable:

- **Local**: run in a Linux container (Python 3.13, Node 22). Not evidence for Windows.
- **Simulated**: made-up repositories, files and events; no network, no account.
- **Actions**: a real run on GitHub's hosted runners.
- **Needs `main`**, **Needs the maintainer**, **Needs a Windows 10/11 PC**: could not be run; see
  [UNVERIFIED-ITEMS.md](UNVERIFIED-ITEMS.md).

Nothing here validates AirPilot on Windows 10 or 11. The `windows-latest` runner is Windows Server.

## New in this pull request

| Test | Command | Result | Label |
| --- | --- | --- | --- |
| Link checker, unit cases | `python3 -B -m unittest discover -s .github/scripts -p "test_*.py"` | 50 run, 50 passed | Local, simulated |
| Link checker on this branch | `python3 -B .github/scripts/check_links.py --repo FrankieBot/AirPilot-Windows-10-11` | Exit 0; no broken link | Local |
| Link checker on the five pull requests merged together | Same command in a scratch merge | 458 links in 41 files, 0 broken | Local |
| Link checker on each pull request alone | Same command per branch | PR 1: 0 of 10 · PR 2: 0 of 458 · PR 3: 0 of 10 · PR 4: 0 of 11 broken | Local |
| Link checker finds real breaks | Renamed `ROADMAP.md` to `Roadmap.md` and reworded one heading in a scratch copy | 14 of 14 reported: 12 links to the file, the address in an issue form, and the anchor | Local |
| Tests notice a broken checker | 22 one-line defects injected, one at a time, in a copy | 22 of 22 made the tests fail | Local |
| Link checker's tests together with the CLA bot's | `unittest discover` over both, in the scratch merge | 85 run, 85 passed | Local |
| Workflow lint: the 2 new workflows | `actionlint` 1.7.12 with shellcheck | 0 findings | Local |
| Workflow lint: all 7 workflows together | Same, in the scratch merge | 0 findings | Local |
| Workflow lint finds real mistakes | 3 mistakes injected in copies | **2 of 3 reported** (a misspelled permission, an unquoted variable). A misspelled field of the event payload was **not** reported: actionlint does not know every payload field | Local |
| The download step refuses a wrong file | The step's own commands with a wrong SHA-256 | Stops with `FAILED` | Local |
| Security review of the 2 new workflows | `zizmor` 1.33.1, normal and pedantic | 0 findings | Local |
| `Links` and `Workflow lint` on GitHub, first round | Head `4202bb0` | `Internal links` passed in 8 s (64 links, 0 broken). `Workflow syntax`, which ran actionlint alone at the time, passed in 5 s. CodeQL passed | Actions |

### What the link checker's 50 cases cover

Normal links, images, folders, reference definitions and HTML attributes · missing files · names that differ only
in case · headings as GitHub names them, including accents, other scripts, repeats, underlined and HTML headings,
explicit ids · this repository's own `blob/main/…` addresses, other branches and other repositories · issue forms
· code blocks, code spans and HTML comments (ignored) · paths that leave the repository · files that are not
text, too large, or symbolic links · exit codes 0, 1 and 2.

**Hostile input** has its own cases: text and file names built to start a GitHub runner command (`::error::`,
`::add-mask::`), line breaks and control characters in a link, `--repo` and `--branch` values with shell
characters, 5,000-character targets, hundreds of broken links.

### Requested cases that do not apply to it, and why

The checker calls no API, has no token, writes nothing and sends no notification. API failures, rate limits,
retries, insufficient permissions, unauthorized users, conflicting labels, duplicate notifications and bot loops
therefore have nothing to exercise in it. Those cases exist for the one script that does talk to GitHub, the CLA
bot, in its own 35 tests (PR 2). Prompt injection: no step feeds text to a language model.

## Existing suites

| Test | Where | Result | Label |
| --- | --- | --- | --- |
| Product, Python | This branch (`main` plus this change) | 72 run, 72 OK, 1 skipped (the Windows-only case) | Local |
| Product, JavaScript | This branch | 28 of 28 | Local |
| Demo file equals its generator | `python3 -B offline_demo.py`, then compare | Identical | Local |
| Product, Python | Scratch merge of PRs 2, 1, 5, 3 | 141 run, 141 OK, 1 skipped | Local |
| Product, JavaScript | Scratch merge | 72 of 72 | Local |
| CLA bot | Scratch merge | 35 of 35 | Local, simulated |
| `suites`, 4 jobs: Windows Server and Ubuntu, Python 3.10 and 3.14, Node 20 and 24 | PR 1 head `10176db`; PR 5 head `8ec0807` | 4 of 4 green on each | Actions |
| Semgrep (new findings), Script tests, Dependency review, CodeQL | PR 2 head `bf7ba8c` | Green | Actions |
| CodeQL | PR 3 and PR 4 heads | Green | Actions |

The Python suites ran with an empty stand-in for `tkinter`, which the container lacks; the Windows-only case is
skipped on Linux.

## Measurements taken once (not added to CI)

| What | Result |
| --- | --- |
| Python coverage (coverage.py 7.18.0), merged tree: `coverage run --branch --source=. --omit='tests/*,.github/*' -m unittest discover -s tests` | 71 % of statements and branches. Lowest: `desktop/overlay.py` 38 %, `desktop/native.py` 44 % (the Win32 code a Linux run cannot reach) |
| JavaScript coverage, merged tree: `node --test --experimental-test-coverage …` | 87.6 % of lines over the files the run loads, test files included. `ui/layer.mjs` 21 %, `ui/tasks.mjs` 55 %; `ui/app.mjs` and `ui/board.mjs` are not loaded by the tests |
| Ruff 0.17.8, defect rules `F,E9` | 0 findings. Formatter: would rewrite 17 files (style only) |
| ESLint 10.17.0, recommended rules | 7 findings, none a defect: 3 empty blocks, 3 deliberate control-character patterns, 1 unused variable |
| zizmor on the 5 pending workflows | 2 "high": `cla.yml` uses `pull_request_target` and `issue_comment`. **By design**: the bot must comment on fork pull requests, and it never checks out or runs their code |
| Issue forms, 20 files in PRs 2, 3 and 4 | All follow GitHub's documented form structure; every label they apply exists. Rendering itself needs `main` |
| Merge compatibility | PR 2 with 1, 5 and 3: clean. PR 2 with PR 4: conflict in 3 files |

## Second round, 18 and 19 December 2026

The policy gate, the health report, zizmor, Ruff, the weekly reports and the draft release workflow.

| Test | Command or method | Result | Label |
| --- | --- | --- | --- |
| All script tests | `python3 -B -m unittest discover -s .github/scripts -p "test_*.py"` | 119 run, 119 passed: 50 link checker, 30 policy gate, 39 health report | Local, simulated |
| Policy gate on this pull request's 6 workflows | `python3 -B .github/scripts/workflow_policy.py` | 0 violations | Local |
| Policy gate on the workflows of PR 1 and PR 2 | Same, pointed at each branch's files | PR 1: 0. PR 2: 1, `cla.yml` starts on `pull_request_target` (rule WP001), **by design** | Local |
| Policy gate on all 11 workflows together, with the exception file | Same, in a scratch copy | 0 violations; the one exception is used and carries its reason | Local |
| Policy gate finds real mistakes | One made-up workflow: a `pull_request_target` trigger, an unpinned action, a write-all token, no time limit, the pull request's title inside a shell command | Exit 1, 6 violations | Local, simulated |
| actionlint on the 6 workflows, and on the made-up one | `actionlint` 1.7.12 | 0 findings; exit 1 on the made-up one | Local |
| zizmor on the 6 workflows | `zizmor --offline --config .github/zizmor.yml .github/workflows`, version 1.33.1 | No findings | Local |
| zizmor on all 11 workflows together | Same, in a scratch copy | No findings; `cla.yml`'s trigger is the one configured exception | Local |
| zizmor finds real mistakes | The same made-up workflow | Exit 14: dangerous trigger, text from the pull request in a shell command, unpinned action, credentials kept by checkout, excessive permissions | Local, simulated |
| zizmor caught a mistake in this work | First draft of `release.yml` | `cache-poisoning`: `setup-node` turns on a package cache by default, in a workflow that produces release files. Fixed with `package-manager-cache: false` | Local |
| Ruff, the 4 rule groups, on `main` and on the trees of PRs 1, 2 and 5 | `ruff check --config .github/lint/ruff.toml .`, version 0.17.8 | 0 findings in each | Local |
| Ruff finds real mistakes | A made-up file that uses a name that does not exist | Exit 1, `F821` | Local, simulated |
| The pinned tools install only from the pinned files | `pip install --require-hashes -r …` for both requirement files, in a new environment | zizmor 1.33.1, Ruff 0.17.8 and Coverage.py 7.18.0 installed | Local |
| Every action pin is the commit of its tagged release | `git ls-remote` for each action, compared with the pin | 6 of 6 match | Local |
| Health report against this repository | `python3 -B .github/scripts/repo_health.py --repo FrankieBot/AirPilot-Windows-10-11`, 19 December 2026, 00:18 UTC | **AMBER**, 3 findings; 42 runs read, 34 passed. The alert lists answered 403 and are shown as "ACCESS REQUIRED", not as zero | Local, real API, read-only |
| SBOM export for the release files | One real request to this repository with the request-then-fetch API, then the workflow's own check | The first version of the step stopped too early: an unfinished report arrives as `{}`. Fixed to wait for an SPDX document; then ready on the second attempt, `SPDX-2.3`, 1 package | Local, real API, read-only |
| Release notes and version check | The workflow's commands on a made-up changelog and made-up versions | `0.4` gets only its own section, `0.40` is not confused with it, a missing section is empty and stops the release; `0.4`, `1.2.0`, `0.4-rc.1` accepted; text with shell characters rejected | Local, simulated |
| The workflows added in this round, on GitHub | First runs, on this pull request | See the next table | Actions |

### First runs on GitHub, 19 December 2026

Commit `8773724`, pull request trigger. Runner images named in the logs: `ubuntu-26.04` and `windows-2025-vs2026`
(Microsoft Windows Server 2025). Times are from job start to job end.

| Check | Result | Time | What the log shows |
| --- | --- | --- | --- |
| `Workflow checks` | Passed | 13 s | 30 policy tests; "6 workflow file(s), no violations"; actionlint 1.7.12 clean; zizmor 1.33.1 clean |
| `Python correctness` | Passed | 7 s | Ruff 0.17.8, no finding |
| `Internal links` | Passed | 4 s | |
| `Suites with coverage (ubuntu-latest)` | Passed | 14 s | 72 Python tests, 1 skipped (the Windows-only case); 28 JavaScript tests. Python coverage 62 % |
| `Suites with coverage (windows-latest)` | Passed | 30 s | 72 Python tests, none skipped; 28 JavaScript tests. Python coverage 65 % |
| `Release suites (ubuntu-latest)` | Passed | 8 s | 72 and 28 tests |
| `Release suites (windows-latest)` | Passed | 23 s | 72 and 28 tests |
| `Release files` (rehearsal) | Passed | 18 s | 72 tracked files, 72 in the archive; SBOM ready on the second attempt, SPDX-2.3; checksums verified |
| `Draft release` | Skipped | | As designed: never on a pull request |
| `Health report` | **Failed** | 5 s | One of its own tests failed. See below |
| CodeQL, both languages | Passed | Under 1 min | |

JavaScript coverage on both systems: 58.57 % of lines, 86.69 % of branches, 88.06 % of functions. These first
figures are a baseline, not a target, and the Windows figures come from a Windows Server image.

**The failure, and what it taught.** On a GitHub runner the variable `GITHUB_STEP_SUMMARY` is always set, and the
report script writes to that file instead of printing. One test expected printed output, so it passed on every
local run and failed on the first real one. Worse, the tests were writing a made-up report into the real summary
of the job. Reproduced locally by setting the variable; fixed by passing the environment into the script as a
parameter; three tests added (the report goes to the summary file when asked, the tests never touch the real
one, the repository name comes from the environment). The script then had 37 cases. A local pass was not
evidence for the runner: the same caution applies to everything else marked "Local" in this file.

**Second run, commit `f6235de`, 00:59 UTC.** Every check passed, `Health report` in 13 seconds with its 37 cases.
It wrote its first real report from inside GitHub Actions, and that report differs from the local one:

- **RED.** Three open code scanning alerts, all of high severity. The workflow's token (`security-events: read`)
  can read that list; an agent session cannot. This was unknown until the run.
- The Dependabot and secret scanning lists answered 403 to the workflow's token as well: "ACCESS REQUIRED".
- The repository's security settings are not returned to the workflow's token, so inside Actions the report
  cannot tell whether push protection is on. It says "ACCESS REQUIRED" instead of raising or clearing that item.
- 58 runs in 30 days, 29.2 wall-clock minutes; six open pull requests, all drafts, the oldest two days old.

Because of that result two cases were added (39 now): the code scanning count is also split by tool and by
branch, and the rule, the file and the line of an alert never appear in the report. The run summary of a public
repository can be read by anyone, so it carries counts only.

The release workflow's last job (attestation and draft release) starts only for a real release: a manual run from
`main` that names a version, or a pushed version tag. It has **not** run:
see [UNVERIFIED-ITEMS.md](UNVERIFIED-ITEMS.md).

### What the policy gate's 30 cases cover

A workflow that follows every rule · each rule broken on its own (`pull_request_target`, an unpinned action, a
token that is not empty or read-only, a job without a time limit, `continue-on-error`, a checkout that keeps the
token, a pull request workflow without a concurrency group, a self-hosted runner) · what stays allowed (write
access on one job, `read-all`, local actions, images pinned by digest, a reusable workflow) · files it cannot
read safely, which count as failures and are never skipped · text inside a script that looks like configuration ·
exceptions: one with a reason waives one rule in one file, one without a reason or for an unknown rule stops the
check, one that matches nothing is reported, one for a file that has not arrived yet is left alone · annotation
text that tries to inject a workflow command · this repository's own workflows.

### What the health report's 39 cases cover

A healthy repository is GREEN · the latest run on the default branch failing is RED, an older failure followed by
a pass is not, and failures on pull requests are not · a low pass rate is AMBER only with enough runs, and
cancelled runs do not count · old pull requests and branches · open serious alerts, with code scanning split
by tool and by branch and no rule, file or line of any alert in the output · a workflow that should stay
off, and one GitHub switched off for inactivity · a default branch without rules, push protection off, a
required-checks rule with an empty list · **what the token cannot read is reported as "ACCESS REQUIRED", never as
zero** · paging, and an error on a later page marks the list incomplete · the optional comparison with an upstream
project, where an unreachable upstream is "unknown" and never "up to date" · names from the API cannot break the
table or mention anyone · output files, exit codes and bad input.

## Not run

| What | Why | Label |
| --- | --- | --- |
| The CLA bot against a real pull request | Its triggers work only from the default branch | Needs `main` |
| Semgrep full scan and SARIF upload | Runs only from `main` | Needs `main` |
| Dependabot reading `dependabot.yml` | Read only from the default branch | Needs `main` |
| Forms rendering in the "New issue" page | Same | Needs `main` |
| Tests of the link checker, the policy gate and the health report, as one check on GitHub | The workflow that runs every script test is in PR 2. Until then the policy gate's and the health report's own workflows run theirs; the link checker's run only locally | Needs `main` |
| The release workflow's last job: attestation and draft release | It starts only for a real release, started from `main` or with a version tag, and that creates a draft in a public repository | Needs the maintainer |
| zizmor's online audits | It runs offline on purpose: no token, no network calls to other repositories | Not executed |
| Anything that creates a public issue, comment or notification | Not authorized, and not needed | Not executed |
| Changing a setting to see its effect | Agent sessions cannot, by design | Needs the maintainer |
| AirPilot on Windows 10 or 11, mixed DPI, several monitors | Outside this work | Needs a Windows 10/11 PC |

## Open risks

1. **Workflows untested on `main`.** Five workflows have only run from pull request branches or never. The first
   day after merging is their real test; [MAINTAINER-GUIDE.md](MAINTAINER-GUIDE.md) says what to look at.
2. **The link checker is custom code.** It follows GitHub's anchor rules as tested here; a GitHub change to
   those rules would show up as false failures. It is not a required check, and one file removes it.
3. **actionlint is pinned by hand.** When GitHub adds workflow syntax, an old actionlint may reject a valid
   file. The fix is two values in one file.
4. **Possible charges outside this change:** the Copilot review rule and the AI scan
   ([TOOL-EVALUATION.md](TOOL-EVALUATION.md)).
5. **The policy gate reads YAML with its own small reader.** It understands the plain block style these workflows
   use and fails on anything else (anchors, tabs, multi-line brackets), so the risk is a false failure, not a
   missed violation. zizmor and actionlint read the same files with full parsers.
6. **Three more pins are updated by hand** (zizmor, Ruff, Coverage.py) until `dependabot.yml` lists their
   folders.
7. **The health report depends on what the workflow's token may read.** Dependabot and secret scanning alerts may
   stay "ACCESS REQUIRED" in Actions; the Security tab remains the place to read them.
