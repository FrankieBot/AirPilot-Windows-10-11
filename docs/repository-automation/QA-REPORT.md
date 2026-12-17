# QA report

What was run for this work on 17 December 2026, with the command and the real result. Each result carries one of
these labels, and they are not interchangeable:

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
| `Links` and `Workflow lint` on GitHub | First runs happen on this pull request | Recorded in the pull request, not here: this file was written before they ran | Actions |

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

## Not run

| What | Why | Label |
| --- | --- | --- |
| The CLA bot against a real pull request | Its triggers work only from the default branch | Needs `main` |
| Semgrep full scan and SARIF upload | Runs only from `main` | Needs `main` |
| Dependabot reading `dependabot.yml` | Read only from the default branch | Needs `main` |
| Forms rendering in the "New issue" page | Same | Needs `main` |
| Link checker's tests on GitHub | The workflow that runs them is in PR 2 | Needs `main` |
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
