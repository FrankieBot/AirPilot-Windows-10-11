# Security policy

AirPilot runs on a person's desktop, can draw over other applications and, when
the person confirms it, can act on a small set of Windows targets. Problems in
those areas matter, and reports are welcome.

*Español: puedes escribir el reporte en español o en inglés.*

## Supported versions

AirPilot is an early prototype with no tagged releases yet. Only the latest
commit on `main` is supported. Fixes are not backported.

## Reporting a vulnerability

**Please do not open a public issue, discussion or pull request for a security
problem.**

Report it privately through GitHub:
[Report a vulnerability](https://github.com/FrankieBot/AirPilot-Windows-10-11/security/advisories/new)
(the **Security** tab of this repository, then **Report a vulnerability**).

Include what you can of the following:

- The commit you tested and how you ran AirPilot (offline demo, `--demo`,
  `--preview` or the experimental Windows mode).
- Your Windows version, and the Python and browser versions if they matter.
- Steps to reproduce, using synthetic data.
- What you expected, what happened, and what an attacker could gain.

Do not include real screenshots of your desktop, credentials, tokens, account
identifiers or other personal data. A fictitious window or a synthetic image is
enough to show the problem.

## What happens next

AirPilot has one maintainer, so reports are handled on a best-effort basis and
there is no guaranteed response time. The maintainer will confirm the report,
work on a fix in a private advisory, and publish the advisory once a fix is on
`main`. You will be credited in the advisory unless you ask not to be. Please
give the maintainer a reasonable chance to fix the problem before you disclose
it.

## In scope

- Bypassing the local server's checks (loopback only, `Host`, `Origin` and the
  session header), or reaching it from another machine or another site.
- Any action on the desktop that happens without the person's confirmation, or
  that reaches an application outside the allowed targets.
- Text, links, HTML, code or commands returned by an AI model being executed
  instead of shown.
- An annotation layer that keeps intercepting the mouse or keyboard after it is
  closed, cancelled or stopped.
- Screen images, questions, tokens or temporary files leaving the machine, or
  being kept, without the person's approval.
- The offline demo reaching the network, the camera, the microphone or the
  screen.
- Weaknesses in this repository's GitHub Actions workflows.

## Out of scope

- Vulnerabilities in third-party software AirPilot can talk to, such as the
  official command-line clients of AI providers, a local model server, the
  browser, Python or Windows. Report those to their vendors.
- Attacks that need administrator rights or prior control of the person's
  Windows account.
- The quality or accuracy of an AI model's answers.

## Safe testing

Test only on machines and accounts you own. Do not test against other people's
desktops, accounts or subscriptions.
