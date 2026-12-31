// Recalculate the Study 15 checkpoint C summary from project totals.
// Arrays in results.json follow the three fresh collections in order.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const data = JSON.parse(readFileSync(new URL("./results.json", import.meta.url)));
const { evaluation, replication, qualification } = data;
const projects = [...evaluation, ...replication, ...qualification];
const trials = data.tasksPerProject * data.drawsPerTask;
const decisions = trials * 2 * data.casesPerClass;
const sum = (values) => values.reduce((total, n) => total + n, 0);

function validate() {
  assert.equal(data.study, 15);
  assert.equal(data.checkpoint, "C");
  assert.equal(data.newLabels, 256);
  assert.equal(data.collections, 3);
  assert.equal(trials, 15);
  assert.equal(decisions, 3840);
  assert.equal(evaluation.length, 8);
  assert.equal(replication.length, 3);
  assert.equal(qualification.length, 2);
  assert.equal(new Set(projects.map((p) => p.project)).size, projects.length);
  for (const project of projects) {
    assert.ok(project.project);
    counts(project.plainPasses, trials);
    if (qualification.includes(project)) continue;
    counts(project.plainCorrect, decisions);
    counts(project.reorderedCorrect, decisions);
    counts(project.alignedCorrect, decisions);
    assert.deepEqual(project.alignedCorrect, project.plainCorrect);
  }
}

function counts(values, limit) {
  assert.equal(values.length, data.collections);
  assert(values.every((n) => Number.isInteger(n) && n >= 0 && n <= limit));
}

// Keep each project's paired scores together. Use the study's project order,
// random seed and nearest-rank percentile convention for all collections.
function interval(gaps) {
  let state = 15001;
  const samples = [];
  for (let draw = 0; draw < 4000; draw++) {
    let total = 0;
    for (let j = 0; j < gaps.length; j++) {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      total += gaps[Math.floor((state / 2 ** 32) * gaps.length)];
    }
    samples.push(total / gaps.length);
  }
  samples.sort((a, b) => a - b);
  return [samples[99], samples[3899]];
}

function summarize(index) {
  // Both classes have equal support, so accuracy equals balanced accuracy.
  const accuracy = (key) =>
    sum(evaluation.map((p) => p[key][index])) / (evaluation.length * decisions);
  const gap = (p) =>
    (p.plainCorrect[index] - p.reorderedCorrect[index]) / decisions;
  const paired = evaluation.map(gap);
  const [low, high] = interval(paired);
  const passes = sum(projects.map((p) => p.plainPasses[index]));
  const controls = projects.length * trials;
  const scores = [
    accuracy("plainCorrect"),
    accuracy("reorderedCorrect"),
    accuracy("alignedCorrect"),
    sum(paired) / paired.length,
    low,
    high,
    sum(replication.map(gap)) / replication.length,
  ];
  const row = scores.map((n) => (100 * n).toFixed(2));
  row.push((controls - passes) + "/" + controls);
  return row;
}

// Check the recomputed values against the rounded figures in the case study.
const expected = [
  "95.05 84.34 95.05 10.71 6.86 15.02 17.53 0/195",
  "95.48 85.12 95.48 10.35 6.67 14.31 16.63 0/195",
  "94.89 84.50 94.89 10.39 6.77 14.37 18.29 0/195",
];

validate();
console.log("Balanced accuracy in %. Gaps and 95% confidence intervals use percentage points.");
console.log(
  "Sample | Original | Reordered | Correct range | Gap | CI low | CI high | " +
    "Replication gap | Original failures",
);
for (let i = 0; i < data.collections; i++) {
  const row = summarize(i);
  assert.deepEqual(row, expected[i].split(" "));
  console.log([i + 1, ...row].join(" | "));
}
