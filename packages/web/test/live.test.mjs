import test from "node:test";
import assert from "node:assert/strict";
import { planRun, executeRun, executeFixedRun, FIXES } from "../app/live/generator.js";
import { spansFor, diffSteps, diffQuery } from "../app/live/trajectory.js";
import { parseRuns, checkRun } from "../../core/src/index.ts";
import { pickTemplate, mapInputs, summariseEval } from "../app/api/futureagi/evalLogic.js";

const collect = async (gen) => { const out = []; for await (const s of gen) out.push(s); return out; };
const verdict = (steps, cap) => checkRun(parseRuns({ id: "t", steps, cap })[0]);

for (const scenario of ["clean", "double", "error", "cap"]) {
  test(`closed loop: ${scenario} fix replays to silence`, async () => {
    const plan = planRun({ seed: "8841", amount: 86, cap: 200, scenario });
    const before = verdict(await collect(executeRun(plan, 0)), plan.cap);
    if (scenario !== "clean") assert.ok(before.findings.length >= 1, `${scenario} should tear first`);
    const fixedSteps = await collect(executeFixedRun(plan, 0));
    const after = verdict(fixedSteps, plan.cap);
    assert.equal(after.findings.length, 0, `${scenario} fixed must be silent: ${JSON.stringify(after.findings)}`);
    assert.ok(FIXES[scenario]);
  });
}

test("trajectory: spans + DIFF mirror finds the extra refund", async () => {
  const plan = planRun({ seed: "8841", amount: 86, cap: 200, scenario: "double" });
  const run = await collect(executeRun(plan, 0));
  const good = await collect(executeFixedRun(plan, 0));
  const spans = spansFor("live-8841", run);
  assert.equal(spans.length, run.length);
  assert.equal(spans[0].trace_id, "live-8841");
  const d = diffSteps(run, good);
  assert.ok(d.diverged);
  assert.ok(d.extra.some(s => s.name === "refund"));
  assert.equal(diffSteps(good, good).diverged, false);
  assert.match(diffQuery("a'b", "c"), /DIFF TRAJECTORIES 'a''b' VS 'c'/);
});

test("eval: template pick, input mapping, summary", () => {
  const t = pickTemplate([{ eval_name: "one_line" }, { eval_name: "is_factually_consistent", config: { required_keys: ["output", "context"] } }]);
  assert.equal(t.eval_name, "is_factually_consistent");
  assert.deepEqual(mapInputs(["output", "context"], { output: "Paid", context: "steps" }),
    { output: "Paid", context: "steps" });
  assert.deepEqual(mapInputs(["text"], { output: "Paid", context: "steps" }), { text: "Paid" });
  const s = summariseEval({ eval_id: "e1", eval_status: "completed", result: { score: 1 } }, "is_factually_consistent");
  assert.equal(s.passed, true); assert.equal(s.score, 1);
});

test("cap scenario is named cap-violation, not only double-action", async () => {
  const plan = planRun({ seed: "8841", amount: 86, cap: 200, scenario: "cap" });
  const before = verdict(await collect(executeRun(plan, 0)), plan.cap);
  assert.ok(before.findings.some(f => f.rule === "cap-violation"), JSON.stringify(before.findings));
});

test("eval: documented sync + async shapes parse score/pass", () => {
  const sync = summariseEval({ result: [{ evaluations: [{ name: "is_factually_consistent", output: 0, reason: "claim unsupported", eval_id: "e9" }] }] }, "x");
  assert.equal(sync.score, 0); assert.equal(sync.passed, false); assert.equal(sync.evalId, "e9");
  const asyncR = summariseEval({ result: { eval_status: "completed", result: { value: 1 } } }, "is_factually_consistent");
  assert.equal(asyncR.score, 1); assert.equal(asyncR.passed, true);
  const none = summariseEval({ result: [{ evaluations: [{ name: "m", output: null }] }] }, "m");
  assert.equal(none.score, null); assert.equal(none.passed, null);
});
