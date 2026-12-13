# Sebastian Marquez · Information security

## Why open with a single step?

I changed the speed in a game I built and got a flag. That part was easy to predict. What I wanted to know was whether I could give somebody else enough information to check the flag without taking my word for it.

[Open the measurement](https://seaboose.me/). Try **Records** to see the two positions and **Rule** to check when the walking limit applies. The [saved report](https://seaboose.github.io/Surge/Example/report.html#E1) and the [eligibility check](https://github.com/seaboose/Surge/blob/8ec22fafec65c70f8150de9044ec51bb5c6dcfb1/unreal/SurgeMovementLab/telemetry/prepare_v2.py#L135-L143) are the parts I would compare first. The network animation further down uses simulated traffic.

## Which version am I looking at?

- [Surge v0.4.5](https://seaboose.me/act.html?project=surge#step-1) follows a movement measurement back to its recording.
- [Insight v0.1.0-preview.1](https://seaboose.me/act.html?project=insight#step-1) asks when a cooldown ends. That exercise runs on its own. The [second exercise](https://seaboose.me/act.html?project=insight#step-3) needs the Surge 0.4.5-acceptance.1 receiver in the preview's Surge folder. The regular Surge download lacks those commands.
- [StudyStep](https://seaboose.me/learn.html?project=studystep#step-1) shows the [v0.4.0 preview](https://github.com/seaboose/StudyStep/tree/dev/studystep-0.4.0). The [public download is v0.3.2](https://github.com/seaboose/StudyStep/releases/tag/v0.3.2).

## What if I change the diagram and get the numbers wrong?

I used Codex to help build the controls and write a check that reads the original report. It calculates the distance from the recorded coordinates and compares the result with the page. I can still draw the wrong conclusion from a correct diagram, so I left the source open for anyone who wants to question it.

## Local review

Serve this directory with `python -m http.server 4216 --bind 127.0.0.1` and visit [the preview](http://127.0.0.1:4216/). GitHub Pages serves the same static files.

Run `node tools/check.mjs` with Node 22 or newer. The offline checks compare the shared profile, project links, media, release labels and cited measurements. They do not contact GitHub.

Edit `assets/profile-sections.html` once and run `node tools/check.mjs --sync` to refresh the three page copies. Edit walkthroughs in `project-catalog.json` and keep the static first steps, project links and downloads aligned. Review each recording against the version it shows before updating its label. Course details live in `course-catalog.json`. Preserve exported files in `investigation/evidence/` byte for byte.
