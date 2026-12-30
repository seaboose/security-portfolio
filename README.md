# Sebastian Marquez · Detection engineering and reverse engineering

I study Information Security at Cal Poly Pomona. Playing competitively made me wonder what a recording could tell someone investigating a cheating report. In my Unreal Engine game, I know which rounds I played and which a program controlled.

[Portfolio](https://seaboose.me/) · [Resume](https://seaboose.me/#resume) · [Coursework](https://seaboose.me/#academics)

## Recorded experiments and project source

### [Surge](https://seaboose.me/surge.html)

Trace a [recorded alert](https://seaboose.me/investigation/#recorded-tour) to the [two positions](https://seaboose.me/investigation/evidence/v0.4.5/demonstration-report.html#E1) that triggered it. [Windows 0.4.5](https://github.com/seaboose/Surge/releases/tag/v0.4.5) · [0.4.6 candidate](https://github.com/seaboose/Surge)

### [Insight](https://seaboose.me/insight.html)

Compare a model’s reading of my dash timer with the compiled instructions. [Standalone source](https://github.com/seaboose/Insight) · [0.1.0-preview.1 download](https://github.com/seaboose/Insight/releases/tag/v0.1.0-preview.1)

### [Parallax](https://seaboose.me/#parallax)

In **Resource tier**, switch from **With feedback** to **First answer**. At input 24, Luna’s prediction changes from Accept to Reject, matching the [program’s decision](showcase.js).

Luna missed 80 of 256 inputs after feedback and none on a second pass without feedback. With one answer per condition, I can’t tell whether feedback caused the difference.

### More experiments

[Study 22 replay](https://seaboose.me/study/#missed-death) · [All 22 studies](https://github.com/seaboose/Surge/tree/main/docs/survive-research) · [100 scoring trials](https://seaboose.me/#timing) · [Measurements](https://github.com/seaboose/Insight/tree/ea1f4da0d7a050cbf192cd4b6c41c1512f59308d/cases/surge-detection) · [Crackmes.one investigations](https://seaboose.me/#crackmes) · [Windows snapshot restore](cases/windows-snapshot/README.md)

[StudyStep](https://seaboose.me/studystep.html) shows how a hint affects recall scores. [0.4.0 preview](https://github.com/seaboose/StudyStep) · [Windows 0.3.2](https://github.com/seaboose/StudyStep/releases/tag/v0.3.2)

## Checking the site locally

Use Node 22 or later to check and build the site, then preview it with Python 3.

```sh
node tools/check.mjs
node tools/package.mjs
python -m http.server 8000 --bind 127.0.0.1 --directory _site
```

## Credits

The site uses [Three.js](assets/vendor/THREE-LICENSE.txt) for the eye and bundles Oxanium under the [SIL Open Font License](fonts/OFL.txt). Most tool marks come from [Simple Icons](https://github.com/simple-icons/simple-icons), with a shield from [Safety](https://www.safetycli.com/) and custom symbols for Bandit, Ghidra and Nmap. Brand names and logos belong to their owners.
