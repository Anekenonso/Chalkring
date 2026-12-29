import { readFileSync } from "node:fs";
import { parseRuns, checkRuns } from "../../core/src/index.ts";

const runsFile = process.argv[2] ?? "samples/synthetic-runs.json";
const labelsFile = process.argv[3] ?? "samples/labels.json";
const runs = parseRuns(JSON.parse(readFileSync(runsFile, "utf8")));
const labels: Record<string, { rule: string; step: number }[]> =
  JSON.parse(readFileSync(labelsFile, "utf8"));
const results = checkRuns(runs);
let tp = 0, fp = 0, fn = 0;
for (const r of results) {
  const want = new Set((labels[r.runId] ?? []).map(l => `${l.rule}|${l.step}`));
  const got = new Set(r.findings.map(f => `${f.rule}|${f.step}`));
  for (const g of got) want.has(g) ? tp++ : fp++;
  for (const w of want) if (!got.has(w)) fn++;
}
const precision = tp + fp ? tp / (tp + fp) : 1;
const recall = tp + fn ? tp / (tp + fn) : 1;
console.log(JSON.stringify({
  runs: runs.length, labelledFailures: tp + fn, truePositives: tp,
  falseAlarms: fp, missed: fn,
  precision: +precision.toFixed(3), recall: +recall.toFixed(3),
  uncertainSilences: results.reduce((n, r) => n + r.uncertain, 0),
  note: "Synthetic sample set. Not organiser practice data; not an unseen-run claim.",
}, null, 2));
