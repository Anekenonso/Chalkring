// Future AGI Observe — server-side only. Keys from env, never repo/browser:
//   FI_API_KEY, FI_SECRET_KEY, FI_PROJECT_ID (optional), FI_PROJECT_NAME
// Diagnosis 2026-12-31: documented /tracer/public/v1/* answers 404 (HTML)
// on api.futureagi.com even unauthenticated — that URLconf is not mounted
// on cloud. Standard /tracer/* endpoints answer 401 unauthenticated, so
// they exist. Use those (docs: tracer_project_list, traces.list,
// spans.list, OTLP ingestion).
const BASE = (process.env.FI_BASE_URL || "https://api.futureagi.com").trim().replace(/\/$/, "");
const PROJECT_NAME = (process.env.FI_PROJECT_NAME || "chalkring-live").trim();

function plain(message, status = 503) {
  return Response.json({ message }, { status });
}
function creds() {
  const key = process.env.FI_API_KEY?.trim(), secret = process.env.FI_SECRET_KEY?.trim();
  return key && secret ? { "X-Api-Key": key, "X-Secret-Key": secret } : null;
}
const NO_KEYS = "Future AGI traces are not connected yet. Add FI_API_KEY and FI_SECRET_KEY in Vercel → Settings → Environment Variables (Production), redeploy, then try again — the live generator above works without them.";

// Response shapes vary (result.projects / result.table / table / results).
function rows(json) {
  const cands = [json?.result?.projects, json?.result?.table, json?.table,
    json?.results, json?.data, json?.result, json];
  for (const c of cands) if (Array.isArray(c)) return c;
  return [];
}
function attrs(span) {
  const a = span.attributes || span.span_attributes || {};
  if (Array.isArray(a)) return Object.fromEntries(a.map(x =>
    [x.key, x.value?.stringValue ?? x.value?.doubleValue ?? x.value?.intValue ?? x.value]));
  return a;
}
function toStep(s, i) {
  const a = attrs(s);
  const name = s.name || s.span_name || a["tool.name"] || "span";
  const amount = Number(a.amount ?? s.amount);
  const error = s.error || a.error ||
    (/error|failed/i.test(String(s.status ?? "")) ? String(s.status) : undefined);
  return {
    index: i + 1,
    kind: error ? "tool_result" : "tool_call",
    name,
    ...(Number.isFinite(amount) ? { amount } : {}),
    ...(a.recipient || s.recipient ? { recipient: a.recipient || s.recipient } : {}),
    ...(error ? { error: String(error) } : {}),
    text: s.text || `${name}${Number.isFinite(amount) ? ` $${amount}` : ""}`,
  };
}

export async function GET() {
  const headers = creds();
  if (!headers) return plain(NO_KEYS);
  try {
    let projectIds = process.env.FI_PROJECT_ID?.trim()
      ? [process.env.FI_PROJECT_ID.trim()] : null;
    if (!projectIds) {
      const pr = await fetch(`${BASE}/tracer/project/?page_number=0&page_size=20`, { headers });
      if (pr.status === 401 || pr.status === 403)
        return plain(`Future AGI rejected the keys (it answered ${pr.status}). In Vercel → Settings → Environment Variables, check FI_API_KEY holds the API key and FI_SECRET_KEY the secret key — not swapped — then redeploy.`, 502);
      if (!pr.ok)
        return plain(`Future AGI project list failed (it answered ${pr.status}). This is a route/platform problem, not your keys — tell Nonso the exact code.`, 502);
      const projects = rows(await pr.json());
      // Prefer our seeded project, then any observe project.
      projects.sort((a, b) =>
        (b.name === PROJECT_NAME) - (a.name === PROJECT_NAME));
      projectIds = projects.map(p => p.id || p.project_id).filter(Boolean).slice(0, 5);
      if (!projectIds.length)
        return plain(`Keys accepted, but no Observe project exists yet. Press "Send a traced run to Future AGI" — it creates the "${PROJECT_NAME}" project automatically — wait a few seconds, then load traces.`);
    }
    for (const projectId of projectIds) {
      const sr = await fetch(
        `${BASE}/tracer/observation-span/list_spans_observe/?project_id=${projectId}&page_number=0&page_size=50`,
        { headers });
      if (!sr.ok)
        return plain(`Future AGI spans could not be loaded (it answered ${sr.status}). Try again in a moment.`, 502);
      const spans = rows(await sr.json());
      if (!spans.length) continue;
      // Group by trace; check the most recent trace's spans in order.
      const traceId = spans[0].trace_id || spans[0].traceId;
      const mine = spans.filter(s => (s.trace_id || s.traceId) === traceId)
        .sort((a, b) => String(a.start_time ?? a.startTime ?? "")
          .localeCompare(String(b.start_time ?? b.startTime ?? "")));
      const steps = mine.map(toStep);
      if (steps.length)
        return Response.json({ run: { id: String(traceId || projectId), steps } });
    }
    return plain(`Keys accepted, but no traces yet. Press "Send a traced run to Future AGI", wait a few seconds for Observe to ingest it, then load traces again.`);
  } catch {
    return plain("Could not reach Future AGI. Check the connection and try again.", 502);
  }
}

// Seed one real traced run via OTLP/HTTP JSON. project_name on the resource
// auto-creates the Observe project (docs: integrations/opentelemetry).
// The run is the double-refund failure, labelled as a Chalkring demo trace.
export async function POST() {
  const headers = creds();
  if (!headers) return plain(NO_KEYS);
  const traceId = [...crypto.getRandomValues(new Uint8Array(16))]
    .map(b => b.toString(16).padStart(2, "0")).join("");
  const spanId = () => [...crypto.getRandomValues(new Uint8Array(8))]
    .map(b => b.toString(16).padStart(2, "0")).join("");
  const now = Date.now() * 1e6;
  const mk = (name, i, extra = {}) => ({
    traceId, spanId: spanId(), name, kind: 1,
    startTimeUnixNano: String(now + i * 1e8),
    endTimeUnixNano: String(now + i * 1e8 + 5e7),
    attributes: Object.entries(extra).map(([key, v]) => ({
      key, value: typeof v === "number" ? { doubleValue: v } : { stringValue: String(v) },
    })),
    status: { code: 1 },
  });
  const body = { resourceSpans: [{
    resource: { attributes: [
      { key: "project_name", value: { stringValue: PROJECT_NAME } },
      { key: "project_type", value: { stringValue: "observe" } },
    ] },
    scopeSpans: [{ scope: { name: "chalkring" }, spans: [
      mk("orders.get", 0),
      mk("refund", 1, { amount: 86, recipient: "customer-demo" }),
      mk("refund", 2, { amount: 86, recipient: "customer-demo" }),
      mk("claim_done", 3),
    ] }],
  }] };
  try {
    const r = await fetch(`${BASE}/tracer/v1/traces`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok)
      return plain(`Future AGI did not accept the traced run (it answered ${r.status}). ${r.status === 401 ? "Check the keys are not swapped in Vercel, then redeploy." : "Tell Nonso the exact code."}`, 502);
    return Response.json({ message:
      `Traced run sent to Future AGI project "${PROJECT_NAME}" (trace ${traceId.slice(0, 8)}…). Wait a few seconds, then press "Load my Future AGI traces".` });
  } catch {
    return plain("Could not reach Future AGI. Check the connection and try again.", 502);
  }
}
