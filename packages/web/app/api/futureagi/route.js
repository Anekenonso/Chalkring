// Future AGI Public Observe API — server-side only.
// Keys come from environment variables, never the repo or the browser:
//   FI_API_KEY, FI_SECRET_KEY, FI_PROJECT_ID (optional; projects searched)
// Docs: https://docs.futureagi.com/docs/api/observe-public
const BASE = (process.env.FI_BASE_URL || "https://api.futureagi.com").trim().replace(/\/$/, "");

function plain(message, status = 503) {
  return Response.json({ message }, { status });
}

export async function GET() {
  // Trim: pasted keys often carry a trailing space/newline, which the
  // platform rejects as a different key.
  const key = process.env.FI_API_KEY?.trim(), secret = process.env.FI_SECRET_KEY?.trim();
  if (!key || !secret) {
    return plain("Future AGI traces are not connected yet. Add FI_API_KEY and FI_SECRET_KEY in Vercel project settings (Production), redeploy, then try again — the live generator above works without them.");
  }
  const headers = { "X-Api-Key": key, "X-Secret-Key": secret };
  try {
    let projectIds = process.env.FI_PROJECT_ID?.trim() ? [process.env.FI_PROJECT_ID.trim()] : null;
    if (!projectIds) {
      const pr = await fetch(`${BASE}/tracer/public/v1/projects/`, { headers });
      if (!pr.ok) return plain(`Future AGI did not accept the keys (it answered ${pr.status}). In Vercel → Settings → Environment Variables, check FI_API_KEY holds the API key and FI_SECRET_KEY the secret key — not swapped — then redeploy.`, 502);
      const pj = await pr.json();
      const list = pj.results || pj.projects || pj.data || pj.result || pj;
      projectIds = Array.isArray(list)
        ? list.map(p => p.id || p.project_id).filter(Boolean).slice(0, 5)
        : [];
      if (!projectIds.length) return plain("Keys accepted, but no Future AGI project exists for them yet. In Future AGI, create an Observe project and run an agent with tracing on, then try again.");
    }
    for (const projectId of projectIds) {
      const tr = await fetch(`${BASE}/tracer/public/v1/projects/${projectId}/traces/?limit=1`, { headers });
      if (!tr.ok) return plain(`Future AGI traces could not be loaded (it answered ${tr.status}). Try again in a moment.`, 502);
      const tj = await tr.json();
      const traces = tj.results || tj.traces || tj.data || tj.result || tj;
      const trace = Array.isArray(traces) ? traces[0] : null;
      if (!trace) continue;
      const traceId = trace.id || trace.trace_id;
      const dr = await fetch(`${BASE}/tracer/public/v1/projects/${projectId}/traces/${traceId}/`, { headers });
      const dj = dr.ok ? await dr.json() : trace;
      const body = dj.data || dj.result || dj;
      const spans = body.spans || body.observations || body.children || trace.spans || [];
      const steps = (Array.isArray(spans) ? spans : []).map((s, i) => ({
        index: i + 1,
        kind: s.error || s.status === "error" ? "tool_result" : "tool_call",
        name: s.name || s.span_name || "span",
        error: s.error || undefined,
        text: s.name || s.span_name || `span ${i + 1}`,
      }));
      if (!steps.length) return plain("That trace has no spans Chalkring can check yet.");
      return Response.json({ run: { id: String(traceId), steps } });
    }
    return plain("Keys accepted, but no traces in your Future AGI project yet. Run an agent with tracing on so a trace lands in Observe, then try again.");
  } catch {
    return plain("Could not reach Future AGI. Check the connection and try again.", 502);
  }
}
