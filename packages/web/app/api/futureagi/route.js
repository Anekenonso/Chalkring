// Future AGI Public Observe API — server-side only.
// Keys come from environment variables, never the repo or the browser:
//   FI_API_KEY, FI_SECRET_KEY, FI_PROJECT_ID (optional; first project used)
// Docs: https://docs.futureagi.com/docs/api/observe-public
const BASE = process.env.FI_BASE_URL || "https://api.futureagi.com";

function plain(message, status = 503) {
  return Response.json({ message }, { status });
}

export async function GET() {
  const key = process.env.FI_API_KEY, secret = process.env.FI_SECRET_KEY;
  if (!key || !secret) {
    return plain("Future AGI traces are not connected yet. Add FI_API_KEY and FI_SECRET_KEY in Vercel project settings, redeploy, then try again — the live generator above works without them.");
  }
  const headers = { "X-Api-Key": key, "X-Secret-Key": secret };
  try {
    let projectId = process.env.FI_PROJECT_ID;
    if (!projectId) {
      const pr = await fetch(`${BASE}/tracer/public/v1/projects/`, { headers });
      if (!pr.ok) return plain("Future AGI did not accept the keys. Check FI_API_KEY and FI_SECRET_KEY in Vercel, then try again.", 502);
      const pj = await pr.json();
      const list = pj.results || pj.projects || pj.data || pj;
      projectId = Array.isArray(list) ? (list[0]?.id || list[0]?.project_id) : null;
      if (!projectId) return plain("No Future AGI project found for these keys yet. Run an agent with tracing on, then try again.");
    }
    const tr = await fetch(`${BASE}/tracer/public/v1/projects/${projectId}/traces/?limit=1`, { headers });
    if (!tr.ok) return plain("Future AGI traces could not be loaded right now. Try again in a moment.", 502);
    const tj = await tr.json();
    const traces = tj.results || tj.traces || tj.data || tj;
    const trace = Array.isArray(traces) ? traces[0] : null;
    if (!trace) return plain("No traces in this Future AGI project yet. Run an agent with tracing on, then try again.");
    const traceId = trace.id || trace.trace_id;
    const dr = await fetch(`${BASE}/tracer/public/v1/projects/${projectId}/traces/${traceId}/`, { headers });
    const dj = dr.ok ? await dr.json() : trace;
    const spans = dj.spans || dj.observations || dj.children || trace.spans || [];
    const steps = (Array.isArray(spans) ? spans : []).map((s, i) => ({
      index: i + 1,
      kind: s.error || s.status === "error" ? "tool_result" : "tool_call",
      name: s.name || s.span_name || "span",
      error: s.error || undefined,
      text: s.name || s.span_name || `span ${i + 1}`,
    }));
    if (!steps.length) return plain("That trace has no spans Chalkring can check yet.");
    return Response.json({ run: { id: String(traceId), steps } });
  } catch {
    return plain("Could not reach Future AGI. Check the connection and try again.", 502);
  }
}
