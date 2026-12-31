# Parallax · Why accuracy fell after a table moved

I changed where a C++ program stored its lookup values. The program gave the same answer on every input, but my sampling code kept reading the old slot. Across eight projects the classifier’s balanced accuracy fell from 95.05% to 84.34%. Supplying the original range of values restored the score.

The classifier received two coordinates and the upper three bits of a six-bit threshold. When the threshold was 12, it saw the range 8–15. The classifier never had to find the moved entry. This comparison measures how much it depended on my sampling rule.

## Inspect one prediction

[Open the public experiment](https://seaboose.me/parallax.html) and keep seed 15001. At checkpoint C, case 9 shows a prediction the classifier had previously gotten right. Select B or D to see how the answer changed.

![The public example shows a missed decision at checkpoint C alongside the training curve and the other held-out cases.](workbench.png)

The example trains locally on one task. Its accuracy differs from the recorded study below. The [source and tests](https://github.com/seaboose/Parallax) cover the browser experiment and an independent C++ reference. The Windows research workbench remains private.

## What changed during training

In the [recorded comparison](https://seaboose.me/parallax.html#study15), moving from 96 to 256 labels corrected 1,322 errors but introduced 1,406 new ones on the reordered table. That left 84 fewer correct decisions across 30,720 cases.

| Training labels | Original | Reordered | Correct range | Inputs only |
| --- | ---: | ---: | ---: | ---: |
| 32 | 90.85% | 83.07% | 90.85% | 80.96% |
| 96 | 93.98% | 84.62% | 93.98% | 82.09% |
| 256 | 95.05% | 84.34% | 95.05% | 81.60% |
| 512 | 95.73% | 85.49% | 95.73% | 82.09% |

I chose the 256-label checkpoint before collection. The 10.71-point drop had a 95% interval of 6.86–15.02 points across eight projects. Two further samples of those same projects gave drops of 10.35 and 10.39 points.

All 75 library-derived tasks used a common decision rule. I excluded tables that stayed unchanged after reordering, which favors examples where layout matters. The experiment leaves open how long an analyst would need to understand an unfamiliar program. I also withheld the overall verdict because I couldn’t measure whole-machine energy use.

## Check the primary comparison

From the portfolio repository root, run `node cases/parallax/verify.mjs` with Node.js 22.13 or later. The [verification script](verify.mjs) recalculates all three checkpoint C comparisons from [project totals](results.json). Replaying the original training would also require the private draws.

My [study record](https://github.com/seaboose/Parallax/blob/main/docs/study-15.md) covers selection, timing, the confidence intervals and the distinction between the 120 evaluation runs and 195 control checks. The [full aggregate data](https://github.com/seaboose/Parallax/blob/main/data/study15.json) includes all four checkpoints.
