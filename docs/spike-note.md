# Phase 1 spike note — 29 Dec 2026

## Proven
- Detector core (7 deterministic rules), CLI `chalkring check`, precision/recall harness: tests 4/4, synthetic set 16 runs, 9/9 labelled failures at exact steps, 0 false alarms.
- Harness caught a real false alarm during the spike (retry-after-decline flagged as double payment); fixed by principle — only successful executions count toward double-action.
- TrajectDB adapter speaks the documented HTTP API (query + spans/batch, ATQL TRAJECTORY pattern, DIFF TRAJECTORIES), verified against a mock server in tests.
- `@future-agi/trajectdb` exists on npm (v1.13.2 at spike time); TrajectDB ships Docker (`ghcr.io/future-agi/trajectdb`), prebuilt binaries and brew.

## UNVERIFIED / blocked here
- Live TrajectDB server: no Docker in the build environment, SDK package not installed here. Next: `docker run` per upstream README, ingest a sample run, run the ATQL query, record versions/output here.
- Organiser practice runs: no access link/format published as of 29 Dec. Synthetic runs used, labelled.
- Nigeria payout/KYC: proceeding without verifying, per Austin's instruction 29 Dec.

## Fallback standing
File/JSON ingest with the identical detector core (already the CLI path). If live TrajectDB blocks on Windows, WSL2/cloud VM for the demo; core unchanged.
