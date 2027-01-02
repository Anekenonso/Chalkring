// Future AGI eval, end to end: pick a hosted template, run it on this run's
// claim vs the recorded evidence, poll if async, return score + pass/fail.
// Keys env-only (FI_API_KEY / FI_SECRET_KEY), same as the trace route.
import { pickTemplate, requiredKeys, mapInputs, summariseEval } from "../evalLogic.js";
const BASE = (process.env.FI_BASE_URL || "https://api.futureagi.com").trim().replace(/\/$/, "");
function creds() {
  const key = process.env.FI_API_KEY?.trim(), secret = process.env.FI_SECRET_KEY?.trim();
  return key && secret ? { "X-Api-Key": key, "X-Secret-Key": secret } : null;
}
const rows = j => [j?.result, j?.data, j?.templates, j].find(Array.isArray) ?? [];

export async function POST(req) {
  const headers = creds();
  if (!headers) return Response.json({ message:
    "Future AGI evals are not connected yet. Add FI_API_KEY and FI_SECRET_KEY in Vercel, redeploy, then run the eval again." }, { status: 503 });
  try {
    const { output, context } = await req.json();
    const lr = await fetch(`${BASE}/sdk/api/v1/get-evals/`, { headers });
    if (!lr.ok) return Response.json({ message:
      `Future AGI eval templates could not be listed (it answered ${lr.status}). ${lr.status === 401 ? "Check the keys are not swapped in Vercel." : "Try again in a moment."}` }, { status: 502 });
    const template = pickTemplate(rows(await lr.json()));
    if (!template) return Response.json({ message:
      "Future AGI answered, but no factual-consistency or code eval template was available to run." }, { status: 502 });
    const evalName = String(template.eval_name ?? template.name ?? template.template_name);
    const inputs = mapInputs(requiredKeys(template), { output, context });
    const rr = await fetch(`${BASE}/sdk/api/v1/new-eval/`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json",
        "Idempotency-Key": `chalkring-${Date.now()}` },
      body: JSON.stringify({ eval_name: evalName, inputs }),
    });
    let json = await rr.json().catch(() => ({}));
    if (!rr.ok) return Response.json({ message:
      `Future AGI eval "${evalName}" did not run (it answered ${rr.status}). ${json?.message ?? json?.detail ?? "Try again in a moment."}` }, { status: 502 });
    // Poll async runs briefly.
    const evalId = json.eval_id ?? json.result?.eval_id ?? json.result?.[0]?.evaluations?.[0]?.eval_id;
    for (let i = 0; i < 10 && evalId && ["pending", "processing"].includes(json.eval_status ?? json.result?.eval_status); i++) {
      await new Promise(r => setTimeout(r, 2000));
      const pr = await fetch(`${BASE}/sdk/api/v1/new-eval/?eval_id=${evalId}`, { headers });
      if (pr.ok) json = await pr.json();
    }
    const s = summariseEval(json, evalName);
    return Response.json({ ...s, message:
      s.score != null
        ? `Metric ${s.evalName}: score ${s.score} — ${s.passed ? "passed" : "did not pass"}.`
        : `Metric ${s.evalName} finished (${s.status}) but Future AGI returned no score — shown honestly, not dressed as a pass.` });
  } catch {
    return Response.json({ message: "Could not reach Future AGI evals. Check the connection and try again." }, { status: 502 });
  }
}
