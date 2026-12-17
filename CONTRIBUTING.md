# Contributing to AirPilot

Thank you for wanting to help. AirPilot is an early prototype of a personal AI
desktop copilot for Windows 10 and 11, maintained by one person. This page says
how to contribute so that your work can be reviewed and merged.

*Español: se aceptan issues y pull requests en español o en inglés. El código,
los nombres y los mensajes de commit van en inglés.*

## Before you start

- **Read the current state.** [README.md](README.md) describes what exists,
  [docs/Verificacion.md](docs/Verificacion.md) says what has actually been
  verified, and [ROADMAP.md](ROADMAP.md) lists what comes next.
- **Open an issue first** for anything larger than a small fix, so the approach
  can be agreed before you spend time on it.
- **Read the license terms.** AirPilot is source-available: free for
  individuals and small businesses, with a commercial license for larger
  companies. Before a pull request is merged, its author accepts the
  [Contributor License Agreement](CLA.md) with one comment. See
  [Licensing of contributions](#licensing-of-contributions).
- Follow the [Code of Conduct](CODE_OF_CONDUCT.md).
- Security problems go through [SECURITY.md](SECURITY.md), never a public issue.

## Rules that are not negotiable

These protect the people who run AirPilot. A pull request that breaks one will
not be merged.

1. **Tests are simulated.** Use synthetic images, fake AI clients, simulated
   monitors and the project's own test windows. Tests must not capture a real
   desktop, turn on a camera or microphone, sign in to any account, download a
   model, spend AI quota or need the public network.
2. **No private data in the repository.** No credentials, tokens, API keys,
   real screenshots, recordings, personal paths, logs or downloaded models.
3. **Guidance is not execution.** Drawing on the screen and acting on an
   application are separate operations. Nothing a model returns is executed:
   no code, commands, links or HTML.
4. **The person stays in control.** Keep the confirmation steps, cancellation
   and the emergency stop. Screen, microphone and camera start off. The local
   server stays on `127.0.0.1` with its request checks.
5. **Original work only.** Do not copy code, assets or text from other
   projects or products, including the ones AirPilot uses as references. If you
   bring in third-party material, say where it comes from and what its license
   is, in the pull request.
6. **No new dependencies without discussion.** The app and its tests use only
   the Python and Node standard libraries today. Propose a dependency in an
   issue first.

## Setting up

You need Python 3.10 or later and Node 20 or later. There is nothing to
install. The native annotation layer needs Windows 10 or 11 with Tk. The
suites also run on Linux when Tk is installed; the Windows-only cases are
skipped there.

Run both suites before you change anything, and again before you open a pull
request. The exact commands are kept in
[CLAUDE.md, section 2](CLAUDE.md#2-arranque-y-pruebas-reproducibles); at the
time of writing they are:

```powershell
python -B -m unittest discover -v -s tests
node --test --test-reporter=spec tests/board.test.mjs tests/tasks.test.mjs
```

To try the app without any device or account, open `AirPilot-Demo.html` or run
`python -B airpilot.py --demo`.

**If you edit anything under `ui/`**, regenerate the offline demo with
`python -B offline_demo.py` and commit the result. Never edit
`AirPilot-Demo.html` by hand.

## Making a change

1. Fork the repository and create a branch from an up-to-date `main`, for
   example `fix/overlay-focus` or `feat/task-pause`. You do not need to ask
   for access: a fork and a pull request are enough.
2. For a bug, write a test that reproduces it first, then fix it.
3. Keep the change small and focused. No unrelated refactoring or reformatting.
4. Update the documentation your change affects.
5. Open a pull request against `main` and fill in the template. Say exactly
   which tests you ran, on which system, and what you could not verify. A
   result on Linux or in the demo is not proof of behaviour on Windows.

## Translations

`README.md` is written in Spanish and is the reference. The files in
[docs/readme](docs/readme) are machine translations: English is complete and
the other languages are summaries. Corrections from people who speak the
language are very welcome and do not need an issue first.

- Keep button names and sample commands in Spanish, as they appear on screen,
  with a gloss in your language.
- Leave the links, the `<a id>` anchors and the row of languages as they are.
- To add a language, copy the closest summary to `README_<code>.md`, add its
  link to the row of languages in `README.md` and in every file in
  `docs/readme`, and say in the notice at the top which commit you translated
  from.
- A translation may lag behind the Spanish README. The notice at the top of
  each file says which commit it follows.

## Review and merging

- Nobody pushes to `main` directly. Every change arrives as a pull request and
  is squash-merged by the maintainer, so the pull request title becomes the
  commit message: plain English, present tense, what changed.
- Automated checks run on every pull request. Workflows from outside
  contributors may wait for the maintainer's approval before they run.
- A bot asks each outside contributor to accept the
  [Contributor License Agreement](CLA.md) in a comment, and shows the result
  as the `CLA` status on the pull request.
- All review conversations must be resolved before merging.
- The maintainer decides what is merged and when. A pull request may be
  declined if it does not fit the roadmap, even when the code is good.

## AI-assisted contributions

AI coding agents are welcome here; much of AirPilot is built with them. If you
use one:

- Say so in the pull request, and say what you checked yourself.
- You are responsible for everything you submit, including its origin and
  license.
- Point your agent at [CLAUDE.md](CLAUDE.md), the project's continuity guide for
  agents, and at the rules above.
- Do not let an agent run AirPilot against your real desktop, accounts or
  devices to "test" a change.

## Licensing of contributions

AirPilot is licensed under your choice of the
[PolyForm Noncommercial License 1.0.0](LICENSES/PolyForm-Noncommercial-1.0.0.md)
or the
[PolyForm Small Business License 1.0.0](LICENSES/PolyForm-Small-Business-1.0.0.md).
[LICENSE.md](LICENSE.md) explains which one applies. Individuals and small
businesses may use, change and share AirPilot for free. Larger companies need a
separate written license from the copyright holder named in [NOTICE](NOTICE);
see [COMMERCIAL.md](COMMERCIAL.md). This makes AirPilot source-available; it is
not open source as the Open Source Initiative defines the term.

Contributions are accepted under the
[AirPilot Contributor License Agreement](CLA.md). In short:

1. You confirm that you read the [license](LICENSE.md) and agree to its terms,
   and that you wrote the contribution, or have the right to submit it.
2. You license your contribution to everyone under the project licenses.
3. You also allow the copyright holder named in [NOTICE](NOTICE), 3AiS Co., to
   use your contribution and to license it under any terms, including
   commercial ones.

You keep the copyright and the credit for your work. The third point is what
lets the project offer commercial licenses and change its license later
without asking every past contributor again. The agreement itself is the full
text in [CLA.md](CLA.md); this list is only a summary.

**How to accept it.** When you open your pull request, a bot posts a comment
with the sentence to use. Reply on the pull request with that sentence and
nothing else:

```
I have read the AirPilot license and the Contributor License Agreement and I agree to their terms.
```

The bot records your acceptance and the `CLA` status turns green. Everyone
with commits in the pull request accepts it the same way. The maintainer,
bots and AI coding agents are not asked: the person who opens the pull request
answers for what an agent wrote. Accepting the agreement does not give anyone
write access to the repository, and none is needed.

If you cannot agree to these terms, open an issue instead of a pull request.
