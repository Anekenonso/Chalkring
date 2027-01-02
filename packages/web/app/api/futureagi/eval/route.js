// Future AGI eval, end to end: pick a hosted template, run it on this run's
// claim vs the recorded evidence, poll if async, return score + pass/fail.
// Keys env-only (FI_API_KEY / FI_SECRET_KEY), same as the trace route.
// A template can complete with only a reason and no score (legacy "reason"
// output type, live-proven on is_factually_consistent) — then poll the stored
// result once, and if still scoreless fall through to the next candidate
// template instead of showing a scoreless panel.
import { pickTemplates, requiredKeys, mapInputs, summariseEval } from "../evalLogic.js";
const BASE = (process.env.FI_BASE_URL || "https://api.futureagi.com").trim().replace(/\/$/, "");
function creds() {
  const key = process.env.FI_API_KEY?.trim(), secret = process.env.FI_SECRET_KEY?.trim();
  return key && secret ? { "X-Api-Key": key, "X-Secret-Key": secret } : null;
}
const rows = j => [j?.result, j?.data, j?.templates, j].find(Array.isArray) ?? [];

async function runTemplate(headers, template, output, context) {
  const evalName = String(template.eval_name ?? template.name ?? template.template_name);
  const inputs = mapInputs(requiredKeys(template), { output, context });
  const rr = await fetch(`${BASE}/sdk/api/v1/new-eval/`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json",
      "Idempotency-Key": `chalkring-${Date.now()}-${evalName}` },
    body: JSON.stringify({ eval_name: evalName, inputs }),
  });
  let json = await rr.json().catch(() => ({}));
  if (!rr.ok) return { error: rr.status, evalName, detail: json?.message ?? json?.detail };
  const evalId = json.eval_id ?? json.result?.eval_id ?? json.result?.[0]?.evaluations?.[0]?.eval_id;
  for (let i = 0; i < 10 && evalId && ["pending", "processing"].includes(json.eval_status ?? json.result?.eval_status); i++) {
    await new Promise(r => setTimeout(r, 2000));
    const pr = await fetch(`${BASE}/sdk/api/v1/new-eval/?eval_id=${evalId}`, { headers });
    if (pr.ok) json = await pr.json();
  }
  let s = summariseEval(json, evalName);
  // Sync reply scoreless: the stored async detail shape may carry the value.
  if (s.score == null && evalId) {
    const pr = await fetch(`${BASE}/sdk/api/v1/new-eval/?eval_id=${evalId}`, { headers });
    if (pr.ok) {
      const polled = summariseEval(await pr.json(), evalName);
      if (polled.score != null) s = { ...polled, evalId: polled.evalId ?? evalId };
    }
  }
  return { summary: s };
}

export async function POST(req) {
  const headers = creds();
  if (!headers) return Response.json({ message:
    "Future AGI evals are not connected yet. Add FI_API_KEY and FI_SECRET_KEY in Vercel, redeploy, then run the eval again." }, { status: 503 });
  try {
    const { output, context } = await req.json();
    const lr = await fetch(`${BASE}/sdk/api/v1/get-evals/`, { headers });
    if (!lr.ok) return Response.json({ message:
      `Future AGI eval templates could not be listed (it answered ${lr.status}). ${lr.status === 401 ? "Check the keys are not swapped in Vercel." : "Try again in a moment."}` }, { status: 502 });
    const templates = pickTemplates(rows(await lr.json())).slice(0, 3);
    if (!templates.length) return Response.json({ message:
      "Future AGI answered, but no factual-consistency or code eval template was available to run." }, { status: 502 });
    let last = null;
    for (const template of templates) {
      const { summary, error, evalName, detail } = await runTemplate(headers, template, output, context);
      if (error) { last = { error, evalName, detail }; continue; }
      last = { summary };
      if (summary.score != null) break;
    }
    if (!last?.summary) return Response.json({ message:
      `Future AGI eval "${last?.evalName}" did not run (it answered ${last?.error}). ${last?.detail ?? "Try again in a moment."}` }, { status: 502 });
    const s = last.summary;
    return Response.json({ ...s, message:
      s.score != null
        ? `Metric ${s.evalName}: score ${s.score} — ${s.passed ? "passed" : "did not pass"}.`
        : `Metric ${s.evalName} finished (${s.status}) but Future AGI returned no score — shown honestly, not dressed as a pass.` });
  } catch {
    return Response.json({ message: "Could not reach Future AGI evals. Check the connection and try again." }, { status: 502 });
  }
}
