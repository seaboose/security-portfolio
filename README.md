# Sebastian Marquez · Detection engineering and reverse engineering

I study Information Security at Cal Poly Pomona. Playing competitively got me interested in detection engineering. I wanted to know what a reviewer could tell from a recording if someone reported one of my better rounds for cheating.

I built Surge to review telemetry on Windows. One source of those records is Survive, a game I made in Unreal Engine to study AI control. Since I can play a round myself or let a program take over, I know who was at the controls when I check a warning. Recording those rounds taught me how to save files without slowing down the game and how to handle them securely.

A few lines of the game became a separate experiment. I took the timer that decides when the character can dash again and asked a model to work out the rule from the compiled instructions.

In Parallax, I study how models revise their answers about obfuscated code. I can compare their predictions with the program’s behavior on each input.

[Portfolio](https://seaboose.me/) · [Interactive resume](https://seaboose.me/#resume) · [Software](https://seaboose.me/#software) · [Investigations](https://seaboose.me/#investigations) · [Academics](https://seaboose.me/#academics) · [Experience](https://seaboose.me/#experience)

## Recorded experiments and project source

### [Crackmes.one investigations](https://seaboose.me/#crackmes)

Five runs returned the same exit code even though the program accepted only one input. A second case shows why a reference in Insight pointed two bytes before the string Surge displayed. The walkthroughs omit the solutions.

### [How a delayed file match affected the score](https://seaboose.me/#timing)

When I delayed a correct match, the game awarded the point in all 20 trials. The game withheld the point in all 20 on-time trials. The [measurements and checker](https://github.com/seaboose/Insight/tree/ea1f4da0d7a050cbf192cd4b6c41c1512f59308d/cases/surge-detection) cover 100 trials in an earlier game build.

### [Surge](https://seaboose.me/surge.html)

I used Surge to check a prediction against what actually happened in a recorded round. In [Study 22](https://seaboose.me/study/#missed-death), my simulator predicted that Recall would dodge a bomb and escape a hook. The recording showed a fatal hit. The [review of all 22 studies](https://github.com/seaboose/Surge/tree/main/docs/survive-research) explains which results I could verify and where the records were incomplete.

In a separate [scripted trial](https://seaboose.me/investigation/#recorded-tour), the character exceeded the walking limit by 3.83 cm. [Report entry E1](https://seaboose.me/investigation/evidence/v0.4.5/demonstration-report.html#E1) gives the two positions and their timestamps.

[Public release v0.4.5](https://github.com/seaboose/Surge/releases/tag/v0.4.5) · [v0.4.6 candidate under review](https://github.com/seaboose/Surge)

### [Insight](https://seaboose.me/insight.html)

Insight shows the instructions in a Windows executable or library without running it. I gave Qwen3 8B the compiled instructions for my game’s dash timer. The model reversed the comparison in both builds. It passed 3 of 9 tests on each build because both rules allow a dash exactly at the deadline.

[Recorded preview v0.1.0-preview.1](https://github.com/seaboose/Insight/releases/tag/v0.1.0-preview.1) · [Current standalone source](https://github.com/seaboose/Insight)

### [Parallax](https://seaboose.me/#parallax)

I used a small virtual machine to change how a program expressed its rule. I asked Luna to predict which resource counts would qualify after the program added a bonus. In Parallax, I could compare each saved prediction with the program’s actual decision.

Input 24 was one of eight checks Luna had already passed. In **Resource tier**, switch from **With feedback** to **First answer** and watch the decision at 24 change from Accept to Reject. The program rejects it too.

I used Parallax to compare saved answers from Insight Bench. The revision with feedback missed 80 of 256 inputs. The second look without feedback kept all 256 right. With one answer per condition, I can’t say whether the feedback caused the difference.

[Check the comparison in JavaScript](showcase.js)

### [StudyStep](https://seaboose.me/studystep.html)

I use StudyStep to make flashcards and check my answers against the original reading. I got a question about the Domain Name System right with a hint, so my unaided score stayed at 0/1. To test my understanding, I tried explaining why I could reach a server by address but couldn’t find it by name.

[v0.4.0 preview shown in the screenshots](https://github.com/seaboose/StudyStep) · [Public release v0.3.2](https://github.com/seaboose/StudyStep/releases/tag/v0.3.2)

## Checking the site locally

With Node 22 or newer, run `node tools/check.mjs` to recalculate the E1 movement from the exported report and check local links, coursework and release labels.

Run `node tools/package.mjs` to build the same site that GitHub Pages publishes. It joins the five largest recordings from the files in `.media` and checks each recording against its original SHA-256 digest. Only the finished movies go into the site.

To preview the build, run `python -m http.server 8000 --bind 127.0.0.1 --directory _site` and open the local address.

## Credits

Oxanium is bundled under the [SIL Open Font License](fonts/OFL.txt). The eye uses [Three.js](assets/vendor/THREE-LICENSE.txt). Most tool marks come from [Simple Icons](https://github.com/simple-icons/simple-icons). The Safety shield comes from [Safety](https://www.safetycli.com/). I use custom symbols for Bandit, Ghidra and Nmap. Brand names and logos belong to their owners.
