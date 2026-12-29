# Measurement — Chalkring vs naive baseline

Reproduce with one command: `npm run harness`

Set: 35 synthetic labelled runs (19 labelled failures) including adversarial
near-misses — negated claims, idempotent retries, status polling,
failed-then-retried caps. Synthetic, labelled as such; not organiser
practice data and not an unseen-run claim.

|  | Chalkring (deterministic rules) | Naive baseline |
| --- | --- | --- |
| True positives | 19/19 labelled failures, exact step | 11/18 labelled failure steps |
| False alarms | **0** | **26** |
| Missed | 0 | 7 labelled steps |
| Precision | 1.000 | 0.297 |
| Recall | 1.000 | 0.611 |
| Uncertain silences | 1 (counted, not flagged) | n/a — it always guesses |

The baseline is a keyword heuristic standing in for a naive LLM judge
("did this run fail, and at which step?"): it flags error language, success
claims and repeated tool names, with no negation, idempotency, cap
arithmetic or evidence checking. It is labelled a heuristic, not a
measured LLM — no API key was used. Its 26 false alarms are exactly the
failure mode Chalkring exists to avoid: crying wolf on clean runs until
the team stops listening. Full false-alarm list is in the harness output.

Live TrajectDB proof: GitHub Actions run 52589193850 (29 Dec 2026) —
ingest, ATQL pattern query and `DIFF TRAJECTORIES ... VS ...` against the
upstream Docker image, ending `LIVE TRAJECTDB PROOF OK`.
