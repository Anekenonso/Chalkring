// Pure helpers for the Future AGI eval route (unit-tested, no fetch here).
// Docs: POST /sdk/api/v1/new-eval/ {eval_name, inputs}; GET get-evals lists
// templates with required_keys. Prefer a factual-consistency template so the
// eval grades the agent's claim against the recorded evidence; fall back to
// the code template one_line so a result still lands end to end.
export const CANDIDATES = ["is_factually_consistent", "groundedness", "faithfulness",
  "factual_accuracy", "is_consistent", "answer_relevancy", "one_line"];

// Templates whose output_type is legacy "reason" return free text and no
// numeric score (live-proven 2027-01-02: is_factually_consistent completed
// with a reason and score null). Prefer scored/pass-fail templates.
export function outputType(t) {
  return String(t?.output_type_normalized ?? t?.output_type ?? t?.config?.output_type ??
    t?.config?.output_type_normalized ?? "").toLowerCase();
}
const typeRank = t => /percent|score|pass/.test(outputType(t)) ? 0
  : /reason/.test(outputType(t)) ? 2 : 1;

export function pickTemplates(templates) {
  const list = Array.isArray(templates) ? templates : [];
  const name = t => String(t.eval_name ?? t.name ?? t.template_name ?? "");
  const picked = [];
  for (const c of CANDIDATES) {
    const hit = list.find(t => name(t) === c);
    if (hit) picked.push(hit);
  }
  if (!picked.length) {
    const hit = list.find(t => /fact|consist|ground/i.test(name(t)));
    if (hit) picked.push(hit);
  }
  // Stable sort: scored templates first, candidate order kept within a rank.
  return picked.map((t, i) => [typeRank(t), i, t]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
}

export function pickTemplate(templates) {
  return pickTemplates(templates)[0] ?? null;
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
// Pass/fail templates return the strings "Passed"/"Failed" (docs: templates
// return Passed or Failed, score templates a number, choices a label) —
// parsing only numbers/booleans dropped that verdict and showed no score.
const asScore = v => {
  if (typeof v === "number" && Number.isFinite(v)) return v > 1 && v <= 100 ? v / 100 : v;
  if (v === true) return 1;
  if (v === false) return 0;
  if (typeof v === "string") {
    const t = v.trim().toLowerCase().replace(/%$/, "");
    if (/^(pass|passed|true|yes|consistent)$/.test(t)) return 1;
    if (/^(fail|failed|false|no|inconsistent)$/.test(t)) return 0;
    if (/^-?\d+(\.\d+)?$/.test(t)) { const n = Number(t); return n > 1 && n <= 100 ? n / 100 : n; }
  }
  return null;
};
// Walk nested result shapes for the first recognisable score field.
function findScore(e, depth = 0) {
  if (!e || typeof e !== "object" || depth > 4) return null;
  for (const k of ["score", "value", "output", "verdict", "result", "choice", "label"]) {
    const v = e[k];
    if (v != null && typeof v !== "object") { const sc = asScore(v); if (sc != null) return sc; }
  }
  for (const k of ["result", "evaluation", "evaluations", "data"]) {
    const v = e[k];
    const sc = Array.isArray(v) ? findScore(v[0], depth + 1) : findScore(v, depth + 1);
    if (sc != null) return sc;
  }
  return null;
}
export function summariseEval(json, evalName) {
  const e = firstEval(json);
  const score = findScore(e) ?? findScore(json);
  const passedRaw = e.passed ?? e.result?.passed;
  const passed = typeof passedRaw === "boolean" ? passedRaw
    : score != null ? score >= 0.5 : null;
  return {
    evalName: e.name ?? e.eval_name ?? evalName,
    evalId: e.eval_id ?? json?.eval_id ?? json?.result?.eval_id ?? e.metadata?.eval_id ?? null,
    status: json?.eval_status ?? json?.result?.eval_status ?? e.status ?? "completed",
    score, passed,
    reason: e.reason ?? e.explanation ?? e.result?.reason ?? e.error_message ?? e.error ?? null,
  };
}
