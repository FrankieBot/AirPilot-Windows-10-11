# Release management

How a version of AirPilot goes from `main` to a published release. The workflow prepares everything and stops at
a **draft**. Publishing is one click by the maintainer and is never automatic.

Status on 19 December 2026: the rehearsal runs on the pull request that adds the workflow, with its result in
[QA-REPORT.md](QA-REPORT.md). The path that creates a real draft has never run: it needs the workflow on `main` and
a decision to release ([UNVERIFIED-ITEMS.md](UNVERIFIED-ITEMS.md)).

## What a release contains

| File | What it is |
| --- | --- |
| `AirPilot-<version>-source.zip` | Every tracked file at the release commit, made with `git archive` |
| `AirPilot-<version>-Demo.html` | The portable demo, exactly as committed |
| `AirPilot-<version>.spdx.json` | The SBOM: the dependency list GitHub holds for the repository, in SPDX format |
| `SHA256SUMS` | A SHA-256 line for each file above |

Plus a signed **build provenance attestation** for each file, stored by GitHub: a statement of which repository,
commit and workflow run produced it.

There is no installer and no `.exe`. Packaging is a separate, undecided product question; until then a release is
source plus the demo.

## Before starting: GO or NO-GO

Go only when every line is true.

- [ ] `main` holds exactly what should ship, and its latest checks are green.
- [ ] `CHANGELOG.md` has a section headed `## <version>` (for example `## 0.4`), with the changes in plain words.
- [ ] The demo was regenerated with `python -B offline_demo.py` and committed, if the interface changed.
- [ ] The latest `Repository health` report is not RED.
- [ ] No critical or high alert is open in the Security tab.
- [ ] The documents say what is validated and what is not. Nothing describes a simulated behaviour as proven on
      Windows 10 or 11.

## Preparing the draft

**From the browser (no git needed).**

1. Actions, `Release (draft)`, **Run workflow**.
2. Branch: `main`. Version: the number without `v`, for example `0.4`.
3. Run. When the three jobs finish, a few minutes later, a draft release named `v0.4` exists.

**With a tag**, for those who prefer git: push a tag such as `v0.4` on the commit to release. The same jobs run.

Either way the workflow refuses to continue when a gate in [QUALITY-GATES.md](QUALITY-GATES.md) fails, and it
never overwrites: if a release with that version exists, it stops. On the browser path it also stops if the tag
exists.

To try the process without creating anything, run the workflow and leave the version empty. That is a rehearsal:
it tests and builds the files as version `0.0.0-rehearsal`, keeps them as a run artifact for 14 days and creates no
release.

## Publishing

1. Open Releases and the draft.
2. Read the notes: they are the changelog section, word for word.
3. Check that the four files are attached.
4. **Publish release.** On the browser path, this is the moment the tag `v<version>` is created.

After publishing, treat a release as permanent: people may already have downloaded it.

## Verifying a download

Anyone can check a published file.

```powershell
# Does the file match the published checksum?
Get-FileHash .\AirPilot-0.4-source.zip -Algorithm SHA256
# Compare with the line for that file in SHA256SUMS.

# Was it built by this repository's release workflow?
gh attestation verify .\AirPilot-0.4-source.zip --repo FrankieBot/AirPilot-Windows-10-11
```

The first command needs only Windows. The second needs the GitHub CLI.

## If something is wrong

| Situation | What to do |
| --- | --- |
| A job fails before the draft | Nothing was created. Fix the cause on `main` and run again |
| The draft is wrong | Delete the draft in Releases. On the tag path, also delete the tag. Then run again |
| A published release is wrong | Do not replace its files. Publish a new version that fixes it and say so in its notes. Mark the bad one as a pre-release, or delete it only if it is harmful |
| The workflow itself misbehaves | Disable it in Actions ([ROLLBACK.md](ROLLBACK.md)); releases can still be created by hand |

## Version numbers

The project has used `0.1`, `0.2` and `0.3`. The workflow accepts two or three numeric parts with an optional
suffix: `0.4`, `0.4.1`, `1.0.0`, `0.4-rc.1`. A version with a suffix is still created as a normal draft; tick
"Set as a pre-release" before publishing if that is what it is.

## Limits

- The suites in the release run on GitHub's Ubuntu and Windows Server images. That is not validation on Windows
  10 or 11 hardware.
- The SBOM lists what GitHub's dependency graph knows. For this repository that is almost nothing, because the
  product uses only standard libraries.
- An attestation proves where a file was built, not that the code is free of defects.
- Attestations are available here because the repository is public ([SOURCES.md](SOURCES.md)).
