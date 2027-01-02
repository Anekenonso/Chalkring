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

export function summariseEval(json, evalName) {
  const r = json?.result ?? json?.data ?? json ?? {};
  const score = r.score ?? r.value ?? r.result?.score ?? null;
  const passed = r.passed ?? (typeof score === "number" ? score >= 0.5 : null);
  return {
    evalName,
    evalId: json?.eval_id ?? r.eval_id ?? r.id ?? null,
    status: json?.eval_status ?? r.status ?? "completed",
    score: typeof score === "number" ? score : null,
    passed,
    reason: r.reason ?? r.explanation ?? r.output ?? null,
  };
}
