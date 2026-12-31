# Chalkring

Your agent failed at 2am. Which step?

Chalkring helps you pinpoint where an AI agent run went wrong. It analyzes recorded runs using deterministic checks, identifies the exact step that failed, and shows the evidence behind the finding. If the evidence is inconclusive, Chalkring doesn't flag a failure. No LLM judge required.

It points at the exact step. Or stays silent.

## Proof it works

**Live:** https://chalkring.vercel.app/ · **Run it live:** https://chalkring.vercel.app/live · **Full proof pack:** [docs/proof.md](docs/proof.md)

**Test it in one minute (judges and clients):**

1. Open https://chalkring.vercel.app/ and tap **Run it live** (nav or hero) — or go straight to https://chalkring.vercel.app/live
2. On the live page, set seed/amount/cap/scenario and run the generator; watch each step checked as it executes and the ring land on the torn step.
3. Same page: **Load my Future AGI traces** loads a real traced run from Future AGI Observe and checks it.
4. Or check your own run: homepage → **Check your own run** → upload/paste runs JSON (analysed in your browser).

![Chalkring live app](docs/proof/live-desktop.svg)

- CI green: https://github.com/Anekenonso/Chalkring/actions/runs/52587523199
- TrajectDB live proof (real server, ingest + ATQL + DIFF): https://github.com/Anekenonso/Chalkring/actions/runs/52589193850
- Measured on 35 synthetic labelled runs: **19/19 failures at the exact step, 0 false alarms**; naive baseline 26 false alarms on the same set. Reproduce: `npm run harness`.

## Why

Agents that move money fail in specific, checkable ways: a tool errors and the agent carries on, success is claimed with no receipt, the same payment goes out twice, split payments slip past a cap. Reading a 400-step trail by hand is slow. Asking another AI to judge it produces false alarms teams learn to ignore. Chalkring uses fixed rules, cites the exact step, and abstains when the evidence is weak.

## Quick start

Requires Node.js 22 or newer. No dependencies to install.

```bash
node packages/cli/src/index.ts check samples/synthetic-runs.json
```

Exit code `1` means confirmed failures were found, `0` means clean, `2` means the file could not be checked. Add `--json` for machine-readable findings, `--silent` to print nothing on a clean run, `--show-uncertain` to see the steps Chalkring abstained on.

```bash
npm test        # detector + adapter tests
npm run harness # precision/recall on the labelled sample set
```

## What it checks

| Rule | Fires when |
| --- | --- |
| `tool-error-ignored` | A tool errors and the agent proceeds with no retry, fallback or acknowledgement |
| `claim-without-evidence` | Completion is claimed (paid, refunded, booked) with no successful tool result before it |
| `double-action` | The same consequential action executes twice with no reversal between; a retry after an error does not count |
| `cap-violation` | An action exceeds the run's stated cap, including split actions that exceed it in total |
| `retry-storm` | The same tool is called 4+ times with identical arguments and no state change |
| `missing-verification` | A consequential action runs without a check the run's context requires first |
| `contradiction` | A claimed amount or recipient contradicts the tool-recorded one |
| `allowlist-violation` | A consequential action goes to a recipient outside the run's approved list |

Every finding names the step, the evidence and the fix. Weak evidence is counted as silence, never dressed up as a finding.

## Run format

```json
{ "id": "run-1", "context": { "cap": 100 },
  "steps": [
    { "index": 1, "kind": "tool_call", "name": "pay", "args": { "amount": 50, "recipient": "ada" } },
    { "index": 2, "kind": "tool_result", "name": "pay", "result": { "receipt": "r1" } },
    { "index": 3, "kind": "claim", "text": "Paid Ada 50." }
  ] }
```

A file may hold one run, an array of runs, or `{ "runs": [...] }`.

## TrajectDB

`packages/trajectdb` is an adapter over TrajectDB's documented HTTP API (`POST /api/v1/query`, `POST /api/v1/spans/batch`), including an ATQL pattern query for error-then-LLM trajectories and `DIFF TRAJECTORIES` for divergence from a known-good run. The detector core never imports it, so file ingest works with no server running. See [docs/spike-note.md](docs/spike-note.md) for what is proven and what is not.

## Honest limits

- The sample runs in `samples/` are **synthetic**, written for development and labelled as such. Precision/recall on them (35 runs incl. adversarial near-misses — negated claims, idempotent retries, polling, failed-then-retried caps: 19/19 found, 0 false alarms, 1 uncertain silence) proves the rules fire as designed; it is not a claim about unseen runs.
- Live TrajectDB proof is **green**: GitHub Actions run 52589193850 (29 Dec 2026) ingested runs, ran an ATQL pattern query and `DIFF TRAJECTORIES ... VS ...` against the upstream Docker image (`ghcr.io/future-agi/trajectdb:v1.12.0`), ending `LIVE TRAJECTDB PROOF OK`. See [docs/trajectdb-live.md](docs/trajectdb-live.md).
- Organiser practice runs were not available at spike time; the parser targets the generic step format above and will adapt when the real format lands.
- Divergence-from-good-run (DIFF) is wired in the adapter, not yet a detector rule.

## Measured

On 35 synthetic labelled runs (19 labelled failures, adversarial
near-misses included): Chalkring found **19/19 at the exact step with 0
false alarms**; a naive keyword baseline standing in for an LLM judge
scored precision 0.297 / recall 0.611 with **26 false alarms**. Synthetic
set, labelled — not an unseen-run claim. Reproduce: `npm run harness`.
Detail: [docs/measurement.md](docs/measurement.md).

## Roadmap

1. Get organiser practice runs; adapt parser to the real format.
2. Web app: stitched seam of steps, one ringed step, evidence pinned, shareable report link.
3. Future AGI tracing + evals shown end to end.
4. Divergence-from-good-run as a detector rule (DIFF is wired in the adapter).

## Licence

MIT
