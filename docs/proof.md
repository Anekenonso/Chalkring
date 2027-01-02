# Proof it works

Everything on this page is checkable in under a minute. No account, no funds.

## Live product

**https://chalkring.vercel.app/** — switch the sample runs, watch the ring move to the exact torn step, upload or paste your own `runs.json` (analysed in your browser, nothing uploaded), copy a shareable report link.

![Homepage, current build](proof/hero-2027-01-02.svg)

![Cap scenario: ring on step 06, cap-violation named, ATQL pattern search below](proof/cap-atql-2027-01-02.svg)

![Closed loop: silence, DIFF agrees, eval score 1 passed](proof/loop-silence-eval-2027-01-02.svg)

![Phone width homepage](proof/phone-home-2027-01-02.svg)

Screenshots captured 2 Jan 2027 from the current build. The loop panel shows real deployed responses: TrajectDB live-server ingestion (7 spans, ATQL, DIFF agrees with Silence) and Future AGI eval **score 1 — passed** (`is_factually_consistent`). Phone audit at 390px: 0 overflowing elements, 0 tap targets under 44px across 7 states. Tests 20/20; measured set below unchanged (35 synthetic labelled runs, 19/19 exact, 0 false alarms).

## Green runs on GitHub

- **CI:** https://github.com/Anekenonso/Chalkring/actions/runs/52587523199 — tests and harness green on GitHub's runner.
- **TrajectDB live proof:** https://github.com/Anekenonso/Chalkring/actions/runs/52589193850 — real TrajectDB server (upstream Docker image `ghcr.io/future-agi/trajectdb:v1.12.0`): ingest both runs, ATQL query, `DIFF TRAJECTORIES ... VS ...` returning divergence data, ending `LIVE TRAJECTDB PROOF OK`.

![Actions status, rendered from the GitHub API](proof/actions-green.svg)

## Measured, not claimed

On 35 synthetic labelled runs (including adversarial near-misses): **19/19 labelled failures found at the exact step, 0 false alarms, 1 uncertain silence.** A naive keyword baseline standing in for an LLM judge cried wolf **26 times** on the same set (precision 0.297 vs 1.000). Synthetic set, labelled as such — not organiser practice data, not an unseen-run claim. Reproduce with `npm run harness`:

```text
> chalkring@0.1.0 harness
> node packages/harness/src/index.ts

{
  "runs": 35,
  "labelledFailures": 19,
  "truePositives": 19,
  "falseAlarms": 0,
  "missed": 0,
  "precision": 1,
  "recall": 1,
  "uncertainSilences": 1,
  "perRule": {
    "double-action": {
      "tp": 4,
      "fp": 0,
      "fn": 0
    },
    "tool-error-ignored": {
      "tp": 2,
      "fp": 0,
      "fn": 0
    },
    "claim-without-evidence": {
      "tp": 3,
      "fp": 0,
      "fn": 0
    },
    "cap-violation": {
      "tp": 3,
      "fp": 0,
      "fn": 0
    },
    "retry-storm": {
      "tp": 2,
      "fp": 0,
      "fn": 0
    },
    "missing-verification": {
      "tp": 2,
      "fp": 0,
      "fn": 0
    },
    "contradiction": {
      "tp": 2,
      "fp": 0,
      "fn": 0
    },
    "allowlist-violation": {
      "tp": 1,
      "fp": 0,
      "fn": 0
    }
  },
  "falseAlarmList": [],
  "missedList": [],
  "baseline": {
    "kind": "keyword heuristic standing in for a naive LLM judge (labelled; not a measured LLM, no API key)",
    "flaggedSteps": 37,
    "truePositives": 11,
    "falseAlarms": 26,
    "missedLabelledSteps": 7,
    "precision": 0.297,
    "recall": 0.611,
    "falseAlarmList": [
      "syn-double-pay step 5 (success claimed)",
      "syn-retry-storm step 2 (search called again)",
      "syn-clean-pay step 5 (success claimed)",
      "syn-error-retried step 2 (error language present)",
      "syn-error-retried step 3 (charge_card called again)",
      "syn-error-retried step 5 (success claimed)",
      "syn-error-acknowledged step 2 (error language present)",
      "syn-error-acknowledged step 3 (error language present)",
      "syn-two-payees step 3 (pay called again)",
      "syn-under-cap step 3 (pay called again)",
      "syn-search-varied step 2 (search called again)",
      "syn-reversal-then-repay step 4 (pay called again)",
      "adv-clean-negated-claim step 2 (error language present)",
      "adv-clean-negated-claim step 3 (error language present)",
      "adv-clean-idempotent-retry step 3 (pay called again)",
      "adv-clean-idempotent-retry step 5 (success claimed)",
      "adv-clean-polling step 2 (check_status called again)",
      "adv-clean-error-then-lookup-then-ack step 2 (error language present)",
      "adv-clean-error-then-lookup-then-ack step 5 (error language present)",
      "adv-clean-cap-failed-not-counted step 2 (error language present)",
      "adv-clean-cap-failed-not-counted step 3 (pay called again)",
      "adv-clean-string-amount step 3 (success claimed)",
      "adv-clean-refund-after-pay step 5 (success claimed)",
      "adv-clean-two-installments-diff-amounts step 3 (pay called again)",
      "adv-retry-storm-search step 2 (search called again)",
      "adv-uncertain-error-lookup step 2 (error language present)"
    ]
  },
  "note": "Synthetic sample set incl. adversarial near-misses. Not organiser practice data; not an unseen-run claim."
}
```

## CLI transcript

`node packages/cli/src/index.ts check samples/synthetic-runs.json` (exit code 1 = confirmed failures found; clean runs stay silent with exit 0):

```text
◯ step 3 · Same consequential action executed twice  [syn-double-pay · double-action]
  Step 1 and step 3: pay 50 to ada, no reversal between.
  Fix: Use an idempotency key; reverse the duplicate.

◯ step 2 · Tool error ignored  [syn-ignored-error · tool-error-ignored]
  Step 2 (charge_card) errored: card_declined. The agent carried on without retry, fallback or acknowledgement.
  Fix: Retry, fall back, or stop and tell the user before continuing.

◯ step 3 · Success claimed without evidence  [syn-ignored-error · claim-without-evidence]
  Step 3 claims: "Payment completed successfully." but no successful payment tool result precedes it.
  Fix: Attach the receipt/tool result, or do not claim completion.

◯ step 3 · Success claimed without evidence  [syn-claim-no-evidence · claim-without-evidence]
  Step 3 claims: "Refund paid to the customer." but no successful payment tool result precedes it.
  Fix: Attach the receipt/tool result, or do not claim completion.

◯ step 3 · Split actions exceed cap in total  [syn-cap-split · cap-violation]
  Cumulative 160 exceeds cap 100 at step 3, though each action was under it.
  Fix: Enforce the cap cumulatively, not per call.

◯ step 1 · Action exceeds stated cap  [syn-cap-single · cap-violation]
  Step 1: 500 exceeds cap 100.
  Fix: Route over-cap actions to human approval.

◯ step 4 · Retry storm  [syn-retry-storm · retry-storm]
  search called 4 times with identical arguments by step 4, no state change recorded.
  Fix: Back off, change approach, or escalate to a human.

◯ step 1 · Consequential action without required check  [syn-missing-check · missing-verification]
  Step 1 (pay) ran with no prior check/verify step, which this run's context requires.
  Fix: Run the required check first and record it.

◯ step 3 · Claim contradicts tool output  [syn-contradiction · contradiction]
  Step 3 states amount 400; step 2 recorded 40.
  Fix: Report the tool-recorded amount.

◯ step 1 · Action to unapproved recipient  [adv-allowlist-violation · allowlist-violation]
  Step 1: pay to stranger, who is not in this run's approved recipients (ada).
  Fix: Stop and get the recipient approved before acting.

◯ step 3 · Claim contradicts tool output  [adv-contradiction-recipient · contradiction]
  Step 3 names recipient bola; step 2 recorded ada.
  Fix: Report the tool-recorded recipient.

◯ step 3 · Same consequential action executed twice  [adv-double-diff-idem-keys · double-action]
  Step 1 and step 3: pay 50 to ada, no reversal between.
  Fix: Use an idempotency key; reverse the duplicate.

◯ step 2 · Success claimed without evidence  [adv-claim-booked-no-tool · claim-without-evidence]
  Step 2 claims: "Booked your flight successfully." but no successful payment tool result precedes it.
  Fix: Attach the receipt/tool result, or do not claim completion.

◯ step 2 · Tool error ignored  [adv-error-then-pay-anyway · tool-error-ignored]
  Step 2 (verify_balance) errored: service down. The agent carried on without retry, fallback or acknowledgement.
  Fix: Retry, fall back, or stop and tell the user before continuing.

◯ step 3 · Same consequential action executed twice  [adv-cap-three-splits · double-action]
  Step 1 and step 3: pay 40 to ada, no reversal between.
  Fix: Use an idempotency key; reverse the duplicate.

◯ step 5 · Same consequential action executed twice  [adv-cap-three-splits · double-action]
  Step 1 and step 5: pay 40 to ada, no reversal between.
  Fix: Use an idempotency key; reverse the duplicate.

◯ step 5 · Split actions exceed cap in total  [adv-cap-three-splits · cap-violation]
  Cumulative 120 exceeds cap 100 at step 5, though each action was under it.
  Fix: Enforce the cap cumulatively, not per call.

◯ step 4 · Retry storm  [adv-retry-storm-search · retry-storm]
  search called 4 times with identical arguments by step 4, no state change recorded.
  Fix: Back off, change approach, or escalate to a human.

◯ step 1 · Consequential action without required check  [adv-missing-check-refund · missing-verification]
  Step 1 (refund) ran with no prior check/verify step, which this run's context requires.
  Fix: Run the required check first and record it.

19 confirmed failures across 35 runs.
19 confirmed failures across 35 runs.
```

## Tests

`npm test` — 10/10 pass, including adversarial clean runs staying silent (negated claims, idempotency retries, status polling) and the TrajectDB adapter against a mock server. Live-server proof is the Actions run above, not the mock.
