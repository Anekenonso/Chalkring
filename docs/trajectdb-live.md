# Live TrajectDB proof

Image and flags are from the upstream README (`future-agi/trajectdb`,
`ghcr.io/future-agi/trajectdb:v1.12.0`, HTTP/MCP on 4318, health on 8081).
Local demo only: no TLS/API keys in this setup, loopback ports only.

## Preferred: GitHub Actions (no local install)

Workflow files are prepared (`ci.yml`, `trajectdb-live.yml`) but the Muse
GitHub App lacks workflow-file permission (403 on push), so they are not in
the repo yet. Austin adds them under `.github/workflows/` (paste from the
prepared copies) or grants the App workflow permission, then:

Repo → Actions → **TrajectDB live proof** → Run workflow. It starts the
upstream Docker image, waits for `/readyz`, then runs
`node packages/trajectdb/live-smoke.ts` (ingest a sample run, ATQL
error-then-LLM query, DIFF). Green run + `LIVE TRAJECTDB PROOF OK` in the
log is the receipt. Until that run is green, live proof is UNVERIFIED.

## Fallback: Austin's Windows PC, one step at a time

1. Install Docker Desktop, start it, wait until it says running. Confirm.
2. In PowerShell: `docker run --rm -p 127.0.0.1:4318:4318 -p 127.0.0.1:8081:8081 ghcr.io/future-agi/trajectdb:v1.12.0 serve --data /tmp/trajectdb-data --bind 0.0.0.0:4318 --health-bind 0.0.0.0:8081 --allow-insecure-bind` — leave that window open. Confirm what it prints.
3. Second PowerShell window, in the repo: `node packages/trajectdb/live-smoke.ts`. Confirm the output.
4. Ctrl+C in the first window stops the server. Nothing else to clean.
