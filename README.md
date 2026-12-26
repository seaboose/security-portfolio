# Sebastian Marquez · Detection engineering and reverse engineering

I study Information Security at Cal Poly Pomona. I built a game in Unreal Engine to test an anti-cheat rule and used its compiled dash timer to check how a model reads x64 instructions.

[Portfolio](https://seaboose.me/) · [Interactive resume](https://seaboose.me/#resume) · [Software](https://seaboose.me/#software) · [Investigations](https://seaboose.me/#investigations) · [Academics](https://seaboose.me/#academics) · [Experience](https://seaboose.me/#experience)

## Recorded experiments and project source

### [Crackmes.one investigations](https://seaboose.me/#crackmes)

Five runs returned the same exit code even though the program accepted only one input. A second case shows why a reference in Insight pointed two bytes before the string Surge displayed. The walkthroughs omit the solutions.

### [How a delayed file match affected the score](https://seaboose.me/#timing)

Delaying a correct match let the player keep the point in all 20 trials. The game withheld the point in all 20 on-time trials. The [measurements and checker](https://github.com/seaboose/Insight/tree/ea1f4da0d7a050cbf192cd4b6c41c1512f59308d/cases/surge-detection) cover 100 trials in an earlier game build.

### [Surge](https://seaboose.me/surge.html)

In a follow-up to Study 22, [an extra dodge in the simulation](https://seaboose.me/surge.html#survival-934) let a bot escape a hook that killed it in the recording. The [review of all 22 studies](https://github.com/seaboose/Surge/tree/main/docs/survive-research) explains which results I could verify and where the records were incomplete.

In a separate [scripted trial](https://seaboose.me/investigation/#recorded-tour), a player exceeded the walking limit by 3.83 cm. [Report entry E1](https://seaboose.me/investigation/evidence/v0.4.5/demonstration-report.html#E1) gives the two positions and their timestamps.

[Public release v0.4.5](https://github.com/seaboose/Surge/releases/tag/v0.4.5) · [v0.4.6 candidate under review](https://github.com/seaboose/Surge)

### [Insight](https://seaboose.me/insight.html)

Qwen3 8B reversed the comparison in both builds of my dash timer. It passed 3 of 9 tests on each build because both rules allow a dash exactly at the deadline.

[Recorded preview v0.1.0-preview.1](https://github.com/seaboose/Insight/releases/tag/v0.1.0-preview.1) · [Current standalone source](https://github.com/seaboose/Insight)

### [StudyStep](https://seaboose.me/studystep.html)

I got the DNS question right with a hint, so my unaided score stayed at 0/1. To test my understanding, I tried explaining why I could reach a server by address but couldn’t find it by name.

[v0.4.0 preview shown in the screenshots](https://github.com/seaboose/StudyStep) · [Public release v0.3.2](https://github.com/seaboose/StudyStep/releases/tag/v0.3.2)

## Checking the site locally

With Node 22 or newer, run `node tools/check.mjs` to recalculate the E1 movement from the exported report and check local links, coursework and release labels.

To preview the site, serve the repository root with `python -m http.server 8000 --bind 127.0.0.1` and open the local address. GitHub Pages serves this directory directly.

## Credits

Oxanium is bundled under the [SIL Open Font License](fonts/OFL.txt). The eye uses [Three.js](assets/vendor/THREE-LICENSE.txt). Most tool marks come from [Simple Icons](https://github.com/simple-icons/simple-icons). The Safety shield comes from [Safety](https://www.safetycli.com/). I use custom symbols for Bandit, Ghidra and Nmap. Brand names and logos belong to their owners.
