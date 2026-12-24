# Sebastian Marquez · Security engineer in the making

I’m a master’s student in Information Security at Cal Poly Pomona. I wanted hands-on experience with detection engineering. I’ve been gaming since my brother and I took over my father’s Nintendo 64, so anti-cheat was an easy place to start.

[Portfolio](https://seaboose.me/) · [Interactive resume](https://seaboose.me/#resume) · [Software](https://seaboose.me/#software) · [Investigations](https://seaboose.me/#investigations) · [Academics](https://seaboose.me/#academics) · [Experience](https://seaboose.me/#experience)

## Project notes

### [Crackmes.one investigations](https://seaboose.me/#crackmes)

Predict what a program’s exit code can tell you, then compare your answer with five recorded runs. Try selecting a string and a byte range to see why two of my analysis tools appeared to disagree. The walkthroughs keep the answers private.

### [Who gets the point?](https://seaboose.me/#timing)

I delayed a correct file match to see what would happen to a player’s score. Pick one of 100 recorded trials from an earlier game build and make a prediction. The [measurements and checker](https://github.com/seaboose/Insight/tree/ea1f4da0d7a050cbf192cd4b6c41c1512f59308d/cases/surge-detection) are available for anyone who wants to check the results.

### [Surge](https://seaboose.me/surge.html)

In a follow-up to Study 22, my simulator said the bot survived. The replay showed a fatal hit. I traced the difference back to [an extra dodge in Survival 9.3.4](https://seaboose.me/surge.html#survival-934). The [notes on all 22 studies](https://github.com/seaboose/Surge/tree/main/docs/survive-research) explain which results I could verify from the original recordings.

Find the step that went 3.83 cm too far in the [recorded trial](https://seaboose.me/investigation/#recorded-tour). You can [check my math](https://seaboose.me/investigation/evidence/v0.4.5/demonstration-report.html#E1) using the two positions Surge recorded.

[Public release v0.4.5](https://github.com/seaboose/Surge/releases/tag/v0.4.5) · [v0.4.6 candidate under review](https://github.com/seaboose/Surge)

### [Insight](https://seaboose.me/insight.html)

I asked a model to read a compiled timer. At exactly eight seconds, its answer agreed with mine. Try a quarter of a second earlier.

[Recorded preview v0.1.0-preview.1](https://github.com/seaboose/Insight/releases/tag/v0.1.0-preview.1) · [Current standalone source](https://github.com/seaboose/Insight)

### [StudyStep](https://seaboose.me/studystep.html)

I got the DNS question right with a hint. Would I know what to check if I could reach a server by its address but couldn’t find it by name?

[v0.4.0 preview shown in the screenshots](https://github.com/seaboose/StudyStep) · [Public release v0.3.2](https://github.com/seaboose/StudyStep/releases/tag/v0.3.2)

## Checking the site locally

Run `node tools/check.mjs` with Node 22 or newer. It checks local links, coursework and release labels. It also recalculates the movement in the interactive E1 example from the exported report.

To preview the site, serve the repository root with `python -m http.server 8000 --bind 127.0.0.1` and open the local address. GitHub Pages serves this directory directly.

## Credits

Oxanium is bundled under the [SIL Open Font License](fonts/OFL.txt). The eye uses [Three.js](assets/vendor/THREE-LICENSE.txt). Most tool marks come from [Simple Icons](https://github.com/simple-icons/simple-icons). The Safety shield comes from [Safety](https://www.safetycli.com/). I use custom symbols for Bandit, Ghidra and Nmap. Brand names and logos belong to their owners.
