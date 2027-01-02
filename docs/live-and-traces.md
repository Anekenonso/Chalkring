# Live proof — generator + Future AGI traces

## Live run generator (`/live`)
The demo agent executes tool calls against an in-memory ledger in the
browser, step by step. Chalkring checks the growing run after every step.
Judges can change seed, amount, cap and scenario — unseen parameters,
same deterministic rules. Scenarios: clean, double payment, ignored
error, cap breach in slices, or auto (seeded). Generated live, labelled
as generated; not organiser practice data, not a recording.

## Future AGI platform traces
Server route `/api/futureagi` uses the standard Observe endpoints
(`GET /tracer/project/`, `GET /tracer/observation-span/list_spans_observe/`)
with `X-Api-Key` / `X-Secret-Key`. Keys live only in environment
variables — never in this repo or the browser.

Why not the documented Public Observe API? Checked 2026-12-31:
`GET https://api.futureagi.com/tracer/public/v1/projects/` answers 404
(HTML) even unauthenticated — that URLconf is not mounted on cloud,
despite docs.futureagi.com/docs/api/observe-public. The standard
`/tracer/*` endpoints answer 401 unauthenticated, so they exist.
404 there was a route problem, never a keys problem.

Austin's steps (keys already in Vercel):
1. Merge the traces-route fix PR; Vercel redeploys automatically.
2. Open `/live` → "Send a traced run to Future AGI". This posts one
   OTLP trace (double-refund demo) to `/tracer/v1/traces`;
   `project_name=chalkring-live` on the resource auto-creates the
   Observe project. No dashboard project setup needed.
3. Wait a few seconds → "Load my Future AGI traces". Spans load and
   Chalkring checks them below.
4. In Future AGI dashboard → Observe → Tracing → `chalkring-live`
   for screenshots.

Status: UNVERIFIED until a live 200 after merge. Mock-tested:
project discovery, span grouping/order, seed payload, 401 message.

## Screenshot checklist (+10 tracing/evals)
- [ ] Future AGI Observe: project trace list with Chalkring runs
- [ ] Trace detail: span tree of a checked run
- [ ] `/live` mid-run: steps forming, CHECKING state
- [ ] `/live` verdict: ringed step + evidence pinned
- [ ] Evals view: `/live` eval result (score/pass) after deploy — UNVERIFIED until then
- [ ] `/live` loop closed: fix applied, replay silent, DIFF clean
- [ ] TrajectDB live proof Actions run (already green: 52589193850)


## Closed loop, TrajectDB cycle, eval (2 Jan 2027)
- **Apply the fix and replay**: same plan re-executes with the fix
  (idempotency key + receipt recorded / retry then claim / cap enforced
  cumulatively). Tested silent for clean/double/error/cap.
- **TrajectDB every cycle**: each completed run (live, fixed, trace) is
  spanned, ATQL-patterned and `DIFF TRAJECTORIES`-compared with the
  known-good run via `/api/trajectdb`. Real server when `TRAJECTDB_URL`
  (+ optional `TRAJECTDB_API_KEY`) is set in Vercel; otherwise a labelled
  in-browser mirror — never presented as the server. CI live-smoke remains
  the upstream-image proof.
- **Future AGI eval**: `/api/futureagi/eval` lists hosted templates, picks
  factual-consistency (code `one_line` fallback), runs
  `POST /sdk/api/v1/new-eval/` on claim vs evidence, polls async, shows
  score/pass. Live score UNVERIFIED until deployed with the existing keys.
