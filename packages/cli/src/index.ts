#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseRuns, checkRuns } from "../../core/src/index.ts";

const [cmd, file, ...flags] = process.argv.slice(2);
if (cmd === "--help" || cmd === "-h" || cmd === "help") {
  console.log("Chalkring — it points at the exact step. Or stays silent.\n\nUsage: chalkring check <runs.json> [--json] [--silent] [--show-uncertain]\n  exit 0 clean · 1 confirmed failures · 2 file could not be checked");
  process.exit(0);
}
if (cmd !== "check" || !file) {
  console.error("Usage: chalkring check <runs.json> [--json] [--silent] [--show-uncertain]");
  process.exit(2);
}
let results;
try {
  results = checkRuns(parseRuns(JSON.parse(readFileSync(file, "utf8"))));
} catch (e) {
  console.error(`Could not check that file: ${(e as Error).message}\nExpected JSON: a run {id, steps:[...]} or {runs:[...]}.`);
  process.exit(2);
}
const total = results.reduce((n, r) => n + r.findings.length, 0);
if (flags.includes("--json")) {
  console.log(JSON.stringify(results, null, 2));
} else if (total === 0) {
  if (!flags.includes("--silent")) {
    const u = results.reduce((n, r) => n + r.uncertain, 0);
    console.log(`No confirmed failures. Chalkring stayed silent${u ? ` on ${u} uncertain step${u > 1 ? "s" : ""}` : ""}.`);
  }
} else {
  for (const r of results) for (const f of r.findings) {
    console.log(`\n◯ step ${f.step} · ${f.title}  [${r.runId} · ${f.rule}]`);
    console.log(`  ${f.evidence}`);
    console.log(`  Fix: ${f.fix}`);
  }
  console.log(`\n${total} confirmed failure${total > 1 ? "s" : ""} across ${results.length} run${results.length > 1 ? "s" : ""}.`);
}
if (flags.includes("--show-uncertain") && !flags.includes("--json"))
  for (const r of results) for (const f of r.uncertainFindings)
    console.log(`\n~ step ${f.step} · ${f.title} (uncertain — Chalkring stayed silent)  [${r.runId} · ${f.rule}]`);
process.exit(total ? 1 : 0);
