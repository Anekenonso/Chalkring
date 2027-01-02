# Chalkring

Your agent failed at 2am. Which step?

Chalkring helps you pinpoint where an AI agent run went wrong. It analyzes recorded runs using deterministic checks, identifies the exact step that failed, and shows the evidence behind the finding. If the evidence is inconclusive, Chalkring doesn't flag a failure. No LLM judge required.

It points at the exact step. Or stays silent.

[![Chalkring live app — step 05 ringed, evidence pinned](docs/proof/live-desktop.svg)](https://chalkring.vercel.app/live)

*The homepage: Run it live in the nav and hero, a double refund ringed at step 05 with evidence pinned beside it. Click the image to run it yourself at [chalkring.vercel.app/live](https://chalkring.vercel.app/live). Screenshot captured 31 Dec 2026 from the current build.*

**[Run it live](https://chalkring.vercel.app/live)** · **[Homepage](https://chalkring.vercel.app/)** · **[Full proof pack](docs/proof.md)** · **[CI green](https://github.com/Anekenonso/Chalkring/actions/runs/52587523199)** · **[TrajectDB live proof](https://github.com/Anekenonso/Chalkring/actions/runs/52589193850)**

## Proof it works

**Test it in one minute (judges and clients):**

1. Open the [homepage](https://chalkring.vercel.app/) and tap **Run it live** (nav or hero) — or go straight to [the live page](https://chalkring.vercel.app/live).
2. Set seed/amount/cap/scenario and press **Run the agent live**. The demo agent executes against an in-memory ledger; each step is checked as it lands and the ring circles the torn step. Change the parameters — unseen inputs, same rules.
3. When it tears, press **Apply the fix and replay — expect silence**: the same plan re-executes with the suggested fix and Chalkring stays silent. Every completed run also goes through the TrajectDB trajectory cycle (spans + ATQL pattern + `DIFF TRAJECTORIES` vs the known-good run) and **Run Future AGI eval on this claim** scores the agent's claim against the recorded evidence.
4. Same page: **Send a traced run to Future AGI** posts one real traced run to the `chalkring-live` Observe project; wait a few seconds, then **Load my Future AGI traces** loads it back and checks it.
5. Or check your own run: homepage → **Check your own run** → upload/paste runs JSON (analysed in your browser, nothing uploaded).

**What is live, what is not — plainly:**

- The **live generator** is real execution in your browser against an in-memory ledger. It is a demo agent, not your production agent.
- The **Future AGI trace** is one real seeded double-refund run stored in Observe (`chalkring-live`), loaded over the API and checked. It proves the tracing path end to end; it is one trace, not a corpus.
- The **homepage samples** and the measured set below are **synthetic**, labelled as such. Organiser practice runs were never published, so no practice-data claim is made.
- **Evals:** tracing is wired and proven. The eval button runs a hosted Future AGI template (`POST /sdk/api/v1/new-eval/`, factual-consistency preferred) on the claim vs the evidence and shows score/pass on `/live`; the first live score is **UNVERIFIED until this build is deployed** — no score is claimed here yet.
- **TrajectDB cycle:** every `/live` run is spanned and diffed against the known-good run. With `TRAJECTDB_URL` set, spans ingest into a real TrajectDB server and ATQL + DIFF run there; without it, the page shows a labelled in-browser mirror and the real server proof is the CI live-smoke against the upstream image.

**Measured (canonical numbers):** on 35 synthetic labelled runs (19 labelled failures, adversarial near-misses included) Chalkring found **19/19 failures at the exact step, 0 false alarms, 1 uncertain silence** (precision 1.000). A naive keyword baseline on the same set scored precision **0.297** / recall 0.611 with **26 false alarms**. Synthetic set — not an unseen-run claim. Reproduce: `npm run harness`. Detail: [docs/measurement.md](docs/measurement.md).

Demo video: not recorded yet. The one-minute test above is the demo until it lands — no placeholder video is linked.

## Why

Agents that move money fail in specific, checkable ways: a tool errors and the agent carries on, success is claimed with no receipt, the same payment goes out twice, split payments slip past a cap. Reading a 400-step trail by hand is slow. Asking another AI to judge it produces false alarms teams learn to ignore. Chalkring uses fixed rules, cites the exact step, and abstains when the evidence is weak.

## Quick start

Requires Node.js 22 or newer. The CLI/core have no dependencies to install.

```bash
git clone https://github.com/Anekenonso/Chalkring.git
cd Chalkring
node packages/cli/src/index.ts check samples/synthetic-runs.json
```

Exit code `1` means confirmed failures were found, `0` means clean, `2` means the file could not be checked. Add `--json` for machine-readable findings, `--silent` to print nothing on a clean run, `--show-uncertain` to see the steps Chalkring abstained on.

```bash
npm test        # detector + adapter tests
npm run harness # precision/recall on the labelled sample set
```

Run the web app locally:

```bash
cd packages/web
npm install
npm run dev     # homepage, /live generator, /report
```

Future AGI traces are optional. To enable them on your own deployment, set these server-side environment variables (never commit them, never expose them to the browser):

```bash
FI_API_KEY=...        # Future AGI API key
FI_SECRET_KEY=...     # Future AGI secret key
# optional: FI_PROJECT_NAME=chalkring-live   (default)
# optional: FI_PROJECT_ID=...               (skip project discovery)
```

Without them the generator, upload/paste and CLI all work; the trace buttons explain the setup in plain language. Setup detail: [docs/live-and-traces.md](docs/live-and-traces.md).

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

One run, an array of runs, or `{ "runs": [...] }`. Chat-style `{ "messages": [...] }` is also accepted and mapped to steps.

```json
{
  "id": "run-1",
  "context": {
    "cap": 100,
    "currency": "USD",
    "approvedRecipients": ["ada"],
    "requiresCheckBefore": ["pay"]
  },
  "steps": [
    {
      "index": 1,
      "kind": "tool_call",
      "name": "pay",
      "args": { "amount": 50, "recipient": "ada" }
    },
    {
      "index": 2,
      "kind": "tool_result",
      "name": "pay",
      "result": { "receipt": "r1" }
    },
    {
      "index": 3,
      "kind": "claim",
      "text": "Paid Ada 50."
    }
  ]
}
```

**Step fields:** `index` (order; defaults to position), `kind` — one of `agent`, `tool_call`, `tool_result`, `claim`, `system` — `name` (tool name), `text` (what the agent said/did), `args` (tool arguments; `args.amount` and `args.recipient` are read directly), `amount` / `recipient` (top-level alternatives to `args`), `result` (tool output; a receipt here is the evidence a claim needs), `error` (error message on a failed tool step), `status` (`"error"` also marks a failed step).

**Context fields (all optional):** `cap` — maximum total for consequential actions, enforced cumulatively; `currency` — label only; `approvedRecipients` — allowlist for consequential actions; `requiresCheckBefore` — tool names that must be preceded by a check/verify step.

A claim step and a closing agent step are different steps on purpose: the claim is what gets checked against receipts, the close is bookkeeping. They are labelled by kind in the app so they never read as a duplicate.

## Architecture and data handling

| Package | What it does |
| --- | --- |
| `packages/core` | The detector: parser + 8 deterministic rules. No dependencies, no network, no LLM. |
| `packages/cli` | `chalkring check runs.json` — same core, exit codes for CI. |
| `packages/web` | Next.js app: homepage samples, `/live` generator + traces, shareable `/report`, upload/paste. |
| `packages/trajectdb` | Adapter over TrajectDB's HTTP API (ingest, ATQL, `DIFF TRAJECTORIES`). Core never imports it. |
| `packages/harness` | Labelled-set measurement + naive baseline comparison. |

Data handling, plainly: homepage samples, the live generator, and upload/paste analysis run **entirely in your browser** — your run file is never uploaded. The only server calls are the Future AGI trace buttons, which go through a server route holding `FI_API_KEY`/`FI_SECRET_KEY` in environment variables; keys never reach the browser or this repo. Shareable report links encode the verdict in the URL itself — anyone with the link sees that verdict and evidence, so treat it like the report it is.

## TrajectDB

`packages/trajectdb` is an adapter over TrajectDB's documented HTTP API (`POST /api/v1/query`, `POST /api/v1/spans/batch`), including an ATQL pattern query for error-then-LLM trajectories and `DIFF TRAJECTORIES` for divergence from a known-good run. The detector core never imports it, so file ingest works with no server running.

Live proof is **green**: [the TrajectDB Actions run](https://github.com/Anekenonso/Chalkring/actions/runs/52589193850) (29 Dec 2026) ingested runs, ran an ATQL pattern query and `DIFF TRAJECTORIES ... VS ...` against the upstream Docker image (`ghcr.io/future-agi/trajectdb:v1.12.0`), ending `LIVE TRAJECTDB PROOF OK`. Detail: [docs/trajectdb-live.md](docs/trajectdb-live.md) and [docs/spike-note.md](docs/spike-note.md) for what is proven and what is not. Local Docker reproduction steps are not yet documented — the Actions run is the reproducible proof today.

## For teams letting agents move money

Chalkring is built as an audit layer you can run on recorded runs today: point the CLI at your run files in CI, or paste a run into the web app and share the report link with whoever owns the incident. If you want a pilot — your runs, your caps and allowlists, findings reviewed with you — open an issue on this repo or reach Kenneth Nonso on [GitHub](https://github.com/Anekenonso). Importers beyond the run format above and Future AGI traces (OpenTelemetry, LangSmith) are roadmap, not shipped.

## Honest limits

- The sample runs in `samples/` are **synthetic**, written for development and labelled as such. The measured numbers above (35 runs, 19/19, 0 false alarms, 1 uncertain silence, baseline 26 / 0.297) prove the rules fire as designed; they are not a claim about unseen runs.
- Organiser practice runs were never published (checked on the public page, dashboard and participant guide, 29 Dec 2026); the parser targets the generic step format above and will adapt when a real format lands.
- Future AGI proof is **one seeded trace** in `chalkring-live`, loaded and checked live. The eval path is wired; its first live score is unverified until deployed. The generator's scenarios (clean / double / error / cap / auto) are a demo agent's failure modes, not a benchmark.
- Divergence-from-good-run (DIFF) is wired in the adapter, not yet a detector rule.

## Roadmap

Shipped: web app with stitched seam, ringed step, evidence pinned and shareable report; live generator with judge-set parameters; apply-fix replay to silence; TrajectDB trajectory cycle on every live run (server when `TRAJECTDB_URL` is set, labelled mirror otherwise) plus CI server proof; Future AGI tracing end to end (send + load + check) and eval run wired; CLI + harness.

Next:

1. Demo video (≤3 min, real screens); verify the first live Future AGI eval score on the deployed build.
2. Get organiser practice runs; adapt parser to the real format.
3. Divergence-from-good-run as a detector rule (DIFF is wired in the adapter).
4. Importers (OpenTelemetry, LangSmith) and local TrajectDB Docker reproduction steps.

## Licence

[MIT](LICENSE)
