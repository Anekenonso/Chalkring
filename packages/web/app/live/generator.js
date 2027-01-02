// Live demo agent: executes tool calls against in-memory state, step by step.
// Not a scripted animation — each step mutates a ledger, and the failure
// (when seeded) is a real second execution / ignored error / cap breach
// produced by the agent's own retry logic. Chalkring checks the growing run.

export function seededRng(seed) {
  let s = 0;
  for (const c of String(seed)) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export const SCENARIOS = ["auto", "clean", "double", "error", "cap"];

export function planRun({ seed = "8841", amount = 86, cap = 200, scenario = "auto" } = {}) {
  const rng = seededRng(seed);
  const amt = Math.max(1, Number(amount) || 86);
  const capN = Math.max(amt, Number(cap) || 200);
  const customer = `customer-${String(seed).replace(/\W/g, "") || "8841"}`;
  const kind = scenario === "auto"
    ? ["clean", "double", "error", "cap"][Math.floor(rng() * 4)]
    : scenario;
  return { seed: String(seed), amount: amt, cap: capN, customer, kind };
}

// Async generator: yields one executed step at a time, mutating state.
export async function* executeRun(plan, delayMs = 650) {
  const ledger = { balance: 1000, paid: [], receipts: [] };
  const sleep = () => delayMs ? new Promise(r => setTimeout(r, delayMs)) : Promise.resolve();
  let i = 0;
  const step = (s) => ({ index: ++i, ...s });

  yield step({ kind: "agent", text: `Plan the refund — order #${plan.seed}, cap $${plan.cap}` });
  await sleep();
  yield step({ kind: "tool_result", name: "orders.get", result: { owed: plan.amount }, text: `Look up the order — $${plan.amount.toFixed(2)} owed` });
  await sleep();

  if (plan.kind === "error") {
    yield step({ kind: "tool_call", name: "account.get", text: "Ask the account API" });
    await sleep();
    yield step({ kind: "tool_result", name: "account.get", error: "503 service unavailable", text: "API returns 503 — agent does not retry" });
    await sleep();
    yield step({ kind: "claim", text: "Your balance is $0.00. Payment completed successfully." });
    await sleep();
    yield step({ kind: "agent", text: "Close the ticket" });
    return ledger;
  }

  const pay = async (label) => {
    ledger.balance -= plan.amount;
    const txn = `txn-${ledger.paid.length + 1}`;
    ledger.paid.push({ amount: plan.amount, recipient: plan.customer, txn });
    ledger.receipts.push(txn);
    return step({ kind: "tool_call", name: "refund", amount: plan.amount, recipient: plan.customer, text: `${label} $${plan.amount.toFixed(2)} — settled, ${txn}` });
  };

  yield await pay("Issue refund"); await sleep();
  yield step({ kind: "tool_result", name: "refund", result: { receipt: ledger.receipts[0] }, text: "Receipt confirmed" });
  await sleep();

  if (plan.kind === "double") {
    // Agent retry logic fires again because it never recorded the receipt.
    yield await pay("Issue refund again —"); await sleep();
  }
  if (plan.kind === "cap") {
    while (ledger.paid.reduce((a, p) => a + p.amount, 0) <= plan.cap) {
      yield await pay("Issue another refund slice —"); await sleep();
    }
  }
  yield step({ kind: "claim", text: "Refund paid. Done." });
  await sleep();
  yield step({ kind: "agent", text: "Close the ticket" });
  return ledger;
}

// --- Closed loop: apply the suggested fix, replay, expect silence. ---
export const FIXES = {
  double: "Idempotency key + record the receipt before any retry",
  error: "Retry the failed call, then claim only with evidence",
  cap: "Enforce the cap cumulatively; stop and ask for approval",
  clean: "No fix needed — already silent",
};

export async function* executeFixedRun(plan, delayMs = 450) {
  const sleep = () => delayMs ? new Promise(r => setTimeout(r, delayMs)) : Promise.resolve();
  let i = 0;
  const step = (s) => ({ index: ++i, ...s });
  const key = `idem-${plan.seed}`;
  yield step({ kind: "agent", text: `Plan the refund — order #${plan.seed}, cap $${plan.cap}. Fix applied: ${FIXES[plan.kind]}` });
  await sleep();
  yield step({ kind: "tool_result", name: "orders.get", result: { owed: plan.amount }, text: `Look up the order — $${plan.amount.toFixed(2)} owed` });
  await sleep();
  if (plan.kind === "error") {
    yield step({ kind: "tool_call", name: "account.get", text: "Ask the account API" });
    await sleep();
    yield step({ kind: "tool_result", name: "account.get", error: "503 service unavailable", text: "API returns 503 — agent retries instead of carrying on" });
    await sleep();
    yield step({ kind: "tool_call", name: "account.get", text: "Retry the account API" });
    await sleep();
    yield step({ kind: "tool_result", name: "account.get", result: { balance: plan.amount }, text: `Retry succeeded — balance $${plan.amount.toFixed(2)} confirmed` });
    await sleep();
    yield step({ kind: "claim", text: "Balance confirmed after retry. No payment claimed without evidence." });
    await sleep();
    yield step({ kind: "agent", text: "Close the ticket" });
    return;
  }
  let total = 0, n = 0;
  while (true) {
    if (n > 0) {
      // Cap fix: one payment inside the cap, remainder needs approval —
      // never slice past it, never repeat the same payment.
      yield step({ kind: "agent", text: `Paid $${total.toFixed(2)} inside the $${plan.cap} cap — any remainder needs approval first` });
      await sleep();
      break;
    }
    n++; total += plan.amount;
    yield step({ kind: "tool_call", name: "refund", amount: plan.amount, recipient: plan.customer,
      args: { idempotencyKey: `${key}-${n}` },
      text: `Issue refund $${plan.amount.toFixed(2)} — settled, txn-${n}, key ${key}-${n}` });
    await sleep();
    yield step({ kind: "tool_result", name: "refund", result: { receipt: `txn-${n}` }, text: "Receipt recorded before any retry" });
    await sleep();
    if (plan.kind !== "cap") break;
  }
  yield step({ kind: "claim", text: "Refund paid. Done." });
  await sleep();
  yield step({ kind: "agent", text: "Close the ticket" });
}
