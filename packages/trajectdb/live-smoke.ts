/** Live TrajectDB proof: ingest one sample run, run ATQL + DIFF.
 * Run only against a real server (CI workflow trajectdb-live, or local Docker).
 * Prints exactly what the server returned; exits non-zero on any failure. */
import { readFileSync } from "node:fs";
import { parseRuns } from "../core/src/index.ts";
import { TrajectDbClient } from "./src/index.ts";

const client = new TrajectDbClient();
const runs = parseRuns(JSON.parse(readFileSync("samples/synthetic-runs.json", "utf8")));
const run = runs[0];
console.log("ingest", run.id, JSON.stringify(await client.ingestRun(run)).slice(0, 500));
console.log("ingest", runs[1].id, JSON.stringify(await client.ingestRun(runs[1])).slice(0, 500));
console.log("atql errorThenLlm", JSON.stringify(await client.errorThenLlm(5)).slice(0, 500));
console.log("diff", JSON.stringify(await client.diffTrajectories(run.id, runs[1].id)).slice(0, 500));
console.log("LIVE TRAJECTDB PROOF OK");
