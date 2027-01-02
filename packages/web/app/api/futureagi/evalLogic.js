// Pure helpers for the Future AGI eval route (unit-tested, no fetch here).
// Docs: POST /sdk/api/v1/new-eval/ {eval_name, inputs}; GET get-evals lists
// templates with required_keys. Prefer a factual-consistency template so the
// eval grades the agent's claim against the recorded evidence; fall back to
// the code template one_line so a result still lands end to end.
export const CANDIDATES = ["is_factually_consistent", "factual_accuracy",
  "is_consistent", "answer_relevancy", "one_line"];

export function pickTemplate(templates) {
  const list = Array.isArray(templates) ? templates : [];
  const name = t => String(t.eval_name ?? t.name ?? t.template_name ?? "");
  for (const c of CANDIDATES) {
    const hit = list.find(t => name(t) === c);
    if (hit) return hit;
  }
  return list.find(t => /fact|consist/i.test(name(t))) ?? null;
}

export function requiredKeys(t) {
  return t?.config?.required_keys ?? t?.required_keys ?? t?.config?.inputs ?? [];
}

// Map Chalkring's verdict text + evidence onto whatever keys the template asks.
export function mapInputs(keys, { output, context }) {
  const inputs = {};
  for (const k of keys.length ? keys : ["output"]) {
    if (/context|evidence|reference|expected|input_text/i.test(k) && !/output/i.test(k)) inputs[k] = context;
    else if (/input|question|prompt/i.test(k)) inputs[k] = context;
    else inputs[k] = output;
  }
  return inputs;
}

// Documented shapes (docs.futureagi.com, checked 2027-01-02):
// sync POST: { result: [ { evaluations: [ { name, output, output_type,
//   reason, runtime, eval_id } ] } ] }
// async poll GET: { result: { eval_status, result: { value, ... } } }
// SDK EvalResult: { score, passed, reason, status, metadata: { eval_id } }
function firstEval(json) {
  const r = json?.result;
  if (Array.isArray(r)) return r[0]?.evaluations?.[0] ?? r[0] ?? {};
  if (r && typeof r === "object") {
    if (Array.isArray(r.evaluations)) return r.evaluations[0] ?? {};
    if (r.result && typeof r.result === "object") return r.result;
    return r;
  }
  return json?.data ?? json ?? {};
}
const asScore = v => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && /^\s*-?\d+(\.\d+)?\s*$/.test(v)) return Number(v);
  if (v === true) return 1;
  if (v === false) return 0;
  return null;
};
export function summariseEval(json, evalName) {
  const e = firstEval(json);
  const score = asScore(e.score ?? e.value ?? e.output ?? e.result?.score ?? e.result?.value);
  const passed = typeof e.passed === "boolean" ? e.passed
    : typeof e.output === "boolean" ? e.output
    : score != null ? score >= 0.5 : null;
  return {
    evalName: e.name ?? e.eval_name ?? evalName,
    evalId: e.eval_id ?? json?.eval_id ?? json?.result?.eval_id ?? e.metadata?.eval_id ?? null,
    status: json?.eval_status ?? json?.result?.eval_status ?? e.status ?? "completed",
    score, passed,
    reason: e.reason ?? e.explanation ?? e.error_message ?? e.error ?? null,
  };
}
