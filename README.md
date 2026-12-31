# Sebastian Marquez · Detection engineering and reverse engineering

I’m a master’s student in Information Security at Cal Poly Pomona. This repository contains the source for [seaboose.me](https://seaboose.me/), including interactive investigations, project documentation and coursework.

[Resume](https://seaboose.me/#resume) · [Coursework](https://seaboose.me/#academics)

## Software

### [Surge](https://seaboose.me/surge.html)

Surge applies detection rules to recorded telemetry on Windows. Each alert links to the original events. The [interactive replay](https://seaboose.me/investigation/#recorded-tour) and [exported report](https://seaboose.me/investigation/evidence/v0.4.5/demonstration-report.html#E1) show the same records in the app and in an offline investigation.

[Windows 0.4.5](https://github.com/seaboose/Surge/releases/tag/v0.4.5) · [0.4.6 candidate](https://github.com/seaboose/Surge)

### [Insight](https://seaboose.me/insight.html)

Insight disassembles Windows x64 binaries without executing them. It maps instructions to the original file bytes and supports comparisons across builds.

[Standalone source](https://github.com/seaboose/Insight) · [0.1.0-preview.1 download](https://github.com/seaboose/Insight/releases/tag/v0.1.0-preview.1) · [Compiled timer comparison](cases/survive-cooldown/README.md)

### [Parallax](https://seaboose.me/#parallax)

Parallax compares model predictions with the output of obfuscated C++ programs. The public browser edition trains a classifier on a single task and shows how individual answers change during training. The Windows research workbench stays private.

[Run Parallax 0.1.0](https://seaboose.me/parallax.html) · [Source and tests](https://github.com/seaboose/Parallax) · [Lookup table experiment](cases/parallax/README.md)

### [StudyStep](https://seaboose.me/studystep.html)

StudyStep stores readings, flashcards and quizzes locally. The preview distinguishes correct answers that required hints from unaided recall.

[0.4.0 preview](https://github.com/seaboose/StudyStep) · [Windows 0.3.2](https://github.com/seaboose/StudyStep/releases/tag/v0.3.2)

## Investigations

- [Survival research](https://github.com/seaboose/Surge/tree/main/docs/survive-research) covers 22 studies of automated play. [Study 22](https://seaboose.me/study/#missed-death) compares the simulated path with the recording.
- [File scan timing](https://seaboose.me/#timing) separates the time to find a match from the time to deliver the report. The [measurements](https://github.com/seaboose/Insight/tree/ea1f4da0d7a050cbf192cd4b6c41c1512f59308d/cases/surge-detection) cover all 100 trials.
- [Crackmes.one writeups by tool, difficulty and topic](https://seaboose.me/#crackmes)
- [Windows snapshot recovery](cases/windows-snapshot/README.md)

## Checking the site locally

Use Node 22 or later to check and build the site, then preview it with Python 3.

```sh
node tools/check.mjs
node tools/package.mjs
python -m http.server 8000 --bind 127.0.0.1 --directory _site
```

## Credits

The site uses [Three.js](assets/vendor/THREE-LICENSE.txt) for the eye and bundles Oxanium under the [SIL Open Font License](fonts/OFL.txt). Most tool marks come from [Simple Icons](https://github.com/simple-icons/simple-icons), with a shield from [Safety](https://www.safetycli.com/) and custom symbols for Bandit, Ghidra and Nmap. Brand names and logos belong to their owners.
