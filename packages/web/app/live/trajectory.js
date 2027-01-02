// TrajectDB trajectory cycle for /live: every completed run is turned into
// TrajectDB spans, queried with ATQL, and diffed against a known-good run.
// Server path: POST /api/trajectdb (TRAJECTDB_URL env). Mirror path: the
// same span shape + DIFF computed in-browser, labelled as a mirror — the
// real server proof is the CI live-smoke against the upstream image.
export function spansFor(runId, steps) {
  return steps.map(s => ({
    trace_id: runId, span_id: `${runId}-${s.index}`, name: s.name ?? s.kind,
    kind: s.kind, status: s.error ? "ERROR" : "OK",
    attributes: { step_index: s.index, text: s.text ?? "", amount: s.amount ?? null, recipient: s.recipient ?? null },
  }));
}
export const ATQL_PATTERN =
  "SELECT trace_id FROM spans WHERE TRAJECTORY 'TOOL(ERROR) >> LLM' LIMIT 20";
// Pattern that matches the failure on screen, with a plain-English label.
export const ATQL_BY_KIND = {
  error: { pattern: ATQL_PATTERN, plain: "find runs where a tool errored and the agent carried on" },
  double: { pattern: "SELECT trace_id FROM spans WHERE TRAJECTORY 'TOOL(refund) >> TOOL(refund)' LIMIT 20",
    plain: "find runs where the same payment tool fired twice" },
  cap: { pattern: "SELECT trace_id FROM spans WHERE TRAJECTORY 'TOOL(refund) >> TOOL(refund) >> TOOL(refund)' LIMIT 20",
    plain: "find runs where payments kept slicing past the cap" },
  clean: { pattern: "SELECT trace_id FROM spans WHERE TRAJECTORY 'TOOL(refund) >> LLM' LIMIT 20",
    plain: "find runs where one payment landed and the agent closed cleanly" },
};
export const atqlFor = kind => ATQL_BY_KIND[kind] ?? ATQL_BY_KIND.clean;
export const diffQuery = (a, b) =>
  `DIFF TRAJECTORIES '${String(a).replace(/'/g, "''")}' VS '${String(b).replace(/'/g, "''")}'`;

// Mirror DIFF: steps in `run` with no counterpart in `good` (by name+kind),
// and good steps missing from run. Same question DIFF TRAJECTORIES answers.
export function diffSteps(run, good) {
  const key = s => `${s.kind}|${s.name ?? ""}`;
  const goodKeys = good.map(key), runKeys = run.map(key);
  const extra = run.filter((s, i) => runKeys.slice(0, i + 1).filter(k => k === key(s)).length >
    goodKeys.filter(k => k === key(s)).length);
  const missing = good.filter((s, i) => goodKeys.slice(0, i + 1).filter(k => k === key(s)).length >
    runKeys.filter(k => k === key(s)).length);
  return { extra, missing, diverged: extra.length > 0 || missing.length > 0 };
}
