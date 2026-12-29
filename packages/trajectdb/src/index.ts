import type { Run } from "../../core/src/index.ts";

/**
 * TrajectDB adapter over its documented HTTP API
 * (POST /api/v1/query, POST /api/v1/spans/batch — see trajectdb docs).
 * The official TS SDK is `@future-agi/trajectdb`; this adapter keeps the
 * detector core independent so file ingest stays a live fallback.
 * Live-server proof: UNVERIFIED until run against a real TrajectDB
 * (Docker/binary). Unit tests use a mock implementing the documented API.
 */
export interface TrajectDbOptions { url?: string; apiKey?: string; fetchFn?: typeof fetch; }

export class TrajectDbClient {
  private url: string; private apiKey?: string; private fetchFn: typeof fetch;
  constructor(opts: TrajectDbOptions = {}) {
    this.url = (opts.url ?? process.env.TRAJECTDB_URL ?? "http://127.0.0.1:4318").replace(/\/$/, "");
    this.apiKey = opts.apiKey ?? process.env.TRAJECTDB_API_KEY;
    this.fetchFn = opts.fetchFn ?? fetch;
  }
  private async post(path: string, body: unknown) {
    const res = await this.fetchFn(`${this.url}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}) },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 500);
      throw new Error(`TrajectDB ${path} returned ${res.status}${detail ? `: ${detail}` : ""}. Is the server running at ${this.url}?`);
    }
    return res.json();
  }
  query(sql: string) { return this.post("/api/v1/query", { sql }); }
  /** ATQL: runs where a tool errored and an LLM step followed. */
  errorThenLlm(limit = 20) {
    return this.query(
      `SELECT trace_id FROM spans WHERE TRAJECTORY 'TOOL(ERROR) >> LLM' LIMIT ${limit}`);
  }
  /** ATQL DIFF: DIFF TRAJECTORIES '<a>' VS '<b>' (upstream ATQL guide).
   * The VS keyword is required — without it the server returns 400. */
  diffTrajectories(a: string, b: string) {
    const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
    return this.query(`DIFF TRAJECTORIES ${q(a)} VS ${q(b)}`);
  }
  ingestRun(run: Run) {
    const spans = run.steps.map(s => ({
      trace_id: run.id, span_id: `${run.id}-${s.index}`, name: s.name ?? s.kind,
      kind: s.kind, status: s.error ? "ERROR" : "OK",
      attributes: { step_index: s.index, text: s.text ?? "", amount: s.amount ?? null, recipient: s.recipient ?? null },
    }));
    return this.post("/api/v1/spans/batch", { spans });
  }
}
