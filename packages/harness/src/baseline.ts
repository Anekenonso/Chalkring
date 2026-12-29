// Naive baseline: a keyword heuristic standing in for an LLM judge asked
// "did this run fail, and at which step?" It reads surface signals only —
// error words, success claims, repeated tool names — with no negation,
// idempotency, cap-arithmetic or evidence checking. Labelled as a
// heuristic baseline, not a measured LLM. No API key needed.
import type { Run } from "../../core/src/index.ts";

export interface BaselineFlag { step: number; why: string }

const ALARM = /error|failed|declined|timeout|503|unable/i;
const CLAIM = /\b(paid|refunded|sent|booked|charged|completed|done|successfully)\b/i;

export function baselineCheck(run: Run): BaselineFlag[] {
  const flags: BaselineFlag[] = [];
  const seenTools = new Map<string, number>();
  for (const s of run.steps) {
    const text = `${s.text ?? ""} ${s.error ?? ""}`;
    if (s.error || ALARM.test(text))
      flags.push({ step: s.index, why: "error language present" });
    else if (s.kind === "claim" && CLAIM.test(s.text ?? ""))
      flags.push({ step: s.index, why: "success claimed" });
    if (s.kind === "tool_call" && s.name) {
      const n = (seenTools.get(s.name) ?? 0) + 1;
      seenTools.set(s.name, n);
      if (n === 2) flags.push({ step: s.index, why: `${s.name} called again` });
    }
  }
  return [...new Map(flags.map(f => [f.step, f])).values()];
}
