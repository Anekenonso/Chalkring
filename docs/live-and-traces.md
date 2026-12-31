# Live proof — generator + Future AGI traces

## Live run generator (`/live`)
The demo agent executes tool calls against an in-memory ledger in the
browser, step by step. Chalkring checks the growing run after every step.
Judges can change seed, amount, cap and scenario — unseen parameters,
same deterministic rules. Scenarios: clean, double payment, ignored
error, cap breach in slices, or auto (seeded). Generated live, labelled
as generated; not organiser practice data, not a recording.

## Future AGI platform traces
Server route `/api/futureagi` reads the Public Observe API
(`https://api.futureagi.com/tracer/public/v1/`, docs:
https://docs.futureagi.com/docs/api/observe-public) with
`X-Api-Key` / `X-Secret-Key` headers. Keys live only in environment
variables — never in this repo or the browser.

Austin's one-time step:
1. app.futureagi.com → Keys → Add API Key; copy API key + secret key.
2. Vercel project → Settings → Environment Variables: add
   `FI_API_KEY`, `FI_SECRET_KEY` (Production). Optional `FI_PROJECT_ID`.
3. Redeploy. Open `/live` → "Load my Future AGI traces".

Without keys the button explains exactly that, in plain language, and
the live generator still works. Status until keys are set: UNVERIFIED.

## Screenshot checklist (+10 tracing/evals)
- [ ] Future AGI Observe: project trace list with Chalkring runs
- [ ] Trace detail: span tree of a checked run
- [ ] `/live` mid-run: steps forming, CHECKING state
- [ ] `/live` verdict: ringed step + evidence pinned
- [ ] Evals view: any eval run over the same traces
- [ ] TrajectDB live proof Actions run (already green: 52589193850)
