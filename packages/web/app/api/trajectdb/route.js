// TrajectDB server cycle: ingest this run + known-good run as spans, run the
// ATQL error-pattern query, then DIFF TRAJECTORIES run VS known-good.
// Needs TRAJECTDB_URL (a reachable TrajectDB server) in Vercel env; without
// it we say so plainly and the page shows the labelled in-browser mirror.
const URL_BASE = (process.env.TRAJECTDB_URL || "").trim().replace(/\/$/, "");
// Tolerate the paste Austin actually made: "writer:<hex>" / "admin:<hex>"
// copied whole from Northflank, or quoted. The secret is after the colon.
const KEY = process.env.TRAJECTDB_API_KEY?.trim()
  .replace(/^["']|["']$/g, "").replace(/^(writer|admin):/i, "").trim();

async function post(path, body) {
  const r = await fetch(`${URL_BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(KEY ? { authorization: `Bearer ${KEY}` } : {}) },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 300) }; }
  if (!r.ok) throw new Error(`TrajectDB answered ${r.status} on ${path}${json?.error ? `: ${String(json.error).slice(0, 120)}` : ""}`);
  return json;
}

export async function POST(req) {
  if (!URL_BASE) return Response.json({ connected: false, message:
    "No TrajectDB server connected yet (TRAJECTDB_URL is not set in Vercel). Showing the in-browser trajectory mirror below; the real server proof runs in CI against the upstream TrajectDB image." }, { status: 503 });
  try {
    const { runId, spans, goodId, goodSpans, pattern, diff } = await req.json();
    await post("/api/v1/spans/batch", { spans });
    await post("/api/v1/spans/batch", { spans: goodSpans });
    const patternResult = await post("/api/v1/query", { sql: pattern });
    const diffResult = await post("/api/v1/query", { sql: diff });
    return Response.json({ connected: true, runId, goodId,
      ingested: spans.length + goodSpans.length, patternResult, diffResult,
      message: `TrajectDB ingested ${spans.length} spans for ${runId}, ran the ATQL pattern query and DIFF TRAJECTORIES against the known-good run.` });
  } catch (e) {
    return Response.json({ connected: false, message:
      `TrajectDB server could not complete the cycle (${e.message}). Showing the in-browser mirror; check TRAJECTDB_URL points at a running TrajectDB.` }, { status: 502 });
  }
}
