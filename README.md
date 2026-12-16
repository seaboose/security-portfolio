# Sebastian Marquez · Information security

[Portfolio](https://seaboose.me/) · [Software](https://seaboose.me/#software) · [Investigations](https://seaboose.me/#investigations) · [Academics](https://seaboose.me/#academics) · [Experience](https://seaboose.me/#experience) · [Resume](https://seaboose.me/resume.html)

> [!NOTE]
> **HTTPS update pending.** Please use [https://seaboose.me/](https://seaboose.me/). I’ve contacted GitHub Support about certificate coverage for the www address. Until that’s resolved, a browser may show a warning there. If you see one, use the link above instead of bypassing it.

## What can you try?

- [Surge](https://seaboose.me/surge.html) follows a movement alert from the game to its evidence. Try the [recorded trial](https://seaboose.me/investigation/#recorded-tour) or check the [original interval](https://seaboose.me/investigation/evidence/v0.4.5/demonstration-report.html#E1). The public download is [v0.4.5](https://github.com/seaboose/Surge/releases/tag/v0.4.5). I’m testing the [v0.4.6 candidate](https://github.com/seaboose/Surge).
- [Insight](https://seaboose.me/insight.html) follows an eight-second cooldown into the compiled program. The recordings show [v0.1.0-preview.1](https://github.com/seaboose/Insight/releases/tag/v0.1.0-preview.1). The [current source](https://github.com/seaboose/Insight) works independently of Surge.
- [StudyStep](https://seaboose.me/studystep.html) uses a networking lesson to explore recall and review. The screenshots show the [v0.4.0 preview](https://github.com/seaboose/StudyStep). The [public download](https://github.com/seaboose/StudyStep/releases/tag/v0.3.2) is v0.3.2.

## How do I check the site?

Run `node tools/check.mjs` with Node 22 or newer. The check follows local links, checks the coursework and release labels, and recalculates the movement shown in the interactive E1 example from the exported report.

To preview the site, serve the repository root with `python -m http.server 8000 --bind 127.0.0.1` and open the local address. GitHub Pages serves this directory directly.

## Credits

Oxanium is bundled under the [SIL Open Font License](fonts/OFL.txt). The eye uses [Three.js](assets/vendor/THREE-LICENSE.txt). Most tool marks come from [Simple Icons](https://github.com/simple-icons/simple-icons). The Safety shield comes from [Safety](https://www.safetycli.com/). I use custom symbols for Bandit, Ghidra and Nmap. Brand names and logos belong to their owners.
