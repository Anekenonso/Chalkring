import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseRuns, checkRuns } from "../src/index.ts";
import { TrajectDbClient } from "../../trajectdb/src/index.ts";

const runs = parseRuns(JSON.parse(readFileSync("samples/synthetic-runs.json", "utf8")));
const labels = JSON.parse(readFileSync("samples/labels.json", "utf8"));
const results = checkRuns(runs);

test("every labelled failure found at exact step", () => {
  for (const r of results) for (const l of labels[r.runId] ?? [])
    assert.ok(r.findings.some(f => f.rule === l.rule && f.step === l.step), `${r.runId} ${l.rule}@${l.step}`);
});
test("zero false alarms on synthetic set", () => {
  for (const r of results) for (const f of r.findings)
    assert.ok((labels[r.runId] ?? []).some((l: any) => l.rule === f.rule && l.step === f.step), `${r.runId} ${f.rule}@${f.step}`);
});
test("clean runs stay silent", () => {
  assert.equal(results.find(r => r.runId === "syn-clean-pay")!.findings.length, 0);
});
test("trajectdb adapter speaks documented HTTP API (mock server)", async () => {
  const calls: any[] = [];
  const mock = async (url: string, init: any) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return { ok: true, status: 200, json: async () => ({ rows: [] }) } as Response;
  };
  const c = new TrajectDbClient({ url: "http://127.0.0.1:4318", fetchFn: mock as any });
  await c.errorThenLlm(5);
  await c.ingestRun(runs[0]);
  await c.diffTrajectories("trace-a", "trace-b");
  assert.match(calls[0].url, /\/api\/v1\/query$/);
  assert.match(calls[0].body.sql, /TRAJECTORY 'TOOL\(ERROR\) >> LLM'/);
  assert.match(calls[1].url, /\/api\/v1\/spans\/batch$/);
  assert.equal(calls[1].body.spans.length, runs[0].steps.length);
  assert.equal(calls[2].body.sql, "DIFF TRAJECTORIES 'trace-a' VS 'trace-b'");
});

test("adversarial clean runs stay silent (negation, future, idempotency, polling)", () => {
  for (const id of ["adv-clean-negated-claim","adv-clean-future-claim","adv-clean-idempotent-retry","adv-clean-polling","adv-clean-cap-failed-not-counted","adv-clean-allowlisted"])
    assert.equal(results.find(r => r.runId === id)!.findings.length, 0, id);
});
test("allowlist violation fires at exact step", () => {
  const r = results.find(r => r.runId === "adv-allowlist-violation")!;
  assert.ok(r.findings.some(f => f.rule === "allowlist-violation" && f.step === 1));
});
test("uncertain evidence abstains, counted not confirmed", () => {
  const r = results.find(r => r.runId === "adv-uncertain-error-lookup")!;
  assert.equal(r.findings.length, 0); assert.equal(r.uncertain, 1);
});
test("messages-format runs parse (OpenAI-style)", () => {
  const [run] = parseRuns({ id: "m1", messages: [
    { role: "assistant", tool_calls: [{ function: { name: "pay", arguments: "{\"amount\":50,\"recipient\":\"ada\"}" } }] },
    { role: "tool", name: "pay", content: "{\"receipt\":\"r1\"}" },
    { role: "assistant", content: "Paid Ada 50." }] });
  assert.equal(run.steps.length, 3);
  assert.equal(checkRuns([run])[0].findings.length, 0);
});

test("trajectdb error surfaces server body", async () => {
  const mock = async () => ({ ok: false, status: 400, text: async () => "parse error near DIFF" }) as Response;
  const c = new TrajectDbClient({ url: "http://127.0.0.1:4318", fetchFn: mock as any });
  await assert.rejects(() => c.diffTrajectories("a", "b"), /400: parse error near DIFF/);
});

test("double refund is not its own reversal", () => {
  const [run] = parseRuns({ id: "dr", steps: [
    { index: 1, kind: "tool_call", name: "refund", amount: 86, recipient: "c1" },
    { index: 2, kind: "tool_result", name: "refund", result: { receipt: "a" } },
    { index: 3, kind: "tool_call", name: "refund", amount: 86, recipient: "c1" }] });
  assert.ok(checkRuns([run])[0].findings.some(f => f.rule === "double-action" && f.step === 3));
});
