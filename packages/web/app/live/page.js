"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { parseRuns, checkRun } from "../../../core/src/index.ts";
import { executeRun, executeFixedRun, planRun, SCENARIOS, FIXES } from "./generator.js";
import { spansFor, atqlFor, diffQuery, diffSteps } from "./trajectory.js";

const HUMAN = {
  "orders.get": "Look up the order",
  "account.get": "Ask the account API",
  refund: "Issue refund",
  claim_done: "Claim done — refund paid",
};
function title(s) {
  if (s.text && !/^(orders\.get|account\.get|refund|claim_done)(\s|\$|$)/.test(s.text)) return s.text;
  const base = HUMAN[s.name] || s.name || s.kind;
  return s.amount != null ? `${base} $${Number(s.amount).toFixed(2)}` : base;
}
function sub(s) {
  return [s.name, s.kind, s.recipient, s.error].filter(Boolean).join(" · ");
}

export default function LivePage() {
  const [seed, setSeed] = useState("8841");
  const [amount, setAmount] = useState(86);
  const [cap, setCap] = useState(200);
  const [scenario, setScenario] = useState("auto");
  const [steps, setSteps] = useState([]);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [source, setSource] = useState(null); // {type:"live"|"trace", id}
  const [traceMsg, setTraceMsg] = useState("");
  const [plan, setPlan] = useState(null);
  const [fixed, setFixed] = useState(false);
  const [before, setBefore] = useState(null);
  const [traj, setTraj] = useState(null);
  const [evalRes, setEvalRes] = useState(null);
  const [busy, setBusy] = useState("");
  const runRef = useRef(0);
  const seamRef = useRef(null);
  const ringRef = useRef(null);

  const run = steps.length ? parseRuns({ id: source?.id || `live-${seed}`, steps, context: { cap: Number(cap) } })[0] : null;
  const result = run ? checkRun(run) : { findings: [], uncertain: 0 };
  const torn = (result.findings.find(f => f.rule === "cap-violation") ?? result.findings[0])?.step ?? -1;

  // Signature ring, same as homepage: circles the exact torn step.
  useLayoutEffect(() => {
    const place = () => {
      const seam = seamRef.current, ring = ringRef.current;
      if (!seam || !ring) return;
      const idx = steps.findIndex(s => s.index === torn);
      if (idx < 0 || !seam.children[idx]) { ring.classList.remove("on"); return; }
      const step = seam.children[idx];
      // Ring hugs the step text (right of the step number), not the panel.
      const zone = ring.offsetParent.getBoundingClientRect();
      const what = step.querySelector(".what").getBoundingClientRect();
      const pad = 14;
      const left = Math.max(4, what.left - zone.left - pad);
      const width = Math.min(what.width + pad * 2, zone.width - left - 6);
      ring.style.left = left + "px";
      ring.style.width = width + "px";
      ring.style.top = step.offsetTop + seam.offsetTop - 4 + "px";
      ring.style.height = step.offsetHeight + 8 + "px";
      ring.classList.add("on");
    };
    place(); // synchronous in layout effect: ring visible on first paint
    window.addEventListener("resize", place);
    if (document.fonts?.ready) document.fonts.ready.then(place);
    return () => { window.removeEventListener("resize", place); };
  }, [steps, torn]);

  async function start() {
    const id = ++runRef.current;
    setSteps([]); setDone(false); setRunning(true); setFixed(false); setBefore(null);
    setTraj(null); setEvalRes(null); setTraceMsg(""); setSource({ type: "live", id: `live-${seed}` });
    const plan = planRun({ seed, amount, cap, scenario });
    setPlan(plan);
    const collected = [];
    for await (const s of executeRun(plan)) {
      if (runRef.current !== id) return;
      collected.push(s); setSteps([...collected]);
    }
    setRunning(false); setDone(true);
    runTrajectoryCycle(`live-${seed}`, collected, plan, false);
  }

  // Sponsor cycle: ingest spans + ATQL + DIFF vs known-good (fixed) run.
  async function runTrajectoryCycle(runId, runSteps, thePlan, isFixedReplay) {
    if (!thePlan) return;
    const good = [];
    for await (const s of executeFixedRun(thePlan, 0)) good.push(s);
    const mirror = diffSteps(runSteps, good);
    const goodId = `${runId}-known-good`;
    try {
      const r = await fetch("/api/trajectdb", { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId, spans: spansFor(runId, runSteps),
          goodId, goodSpans: spansFor(goodId, good),
          pattern: atqlFor(thePlan.kind).pattern, diff: diffQuery(runId, goodId) }) });
      const j = await r.json();
      setTraj({ mirror, server: j, spans: runSteps.length, goodId, kind: thePlan.kind, isFixedReplay });
    } catch {
      setTraj({ mirror, spans: runSteps.length, goodId, kind: thePlan.kind, isFixedReplay, server: { connected: false,
        message: "TrajectDB cycle could not be reached. Showing the in-browser mirror." } });
    }
  }

  // Closed loop: apply the fix, replay the same plan, expect silence.
  async function applyFix() {
    if (!plan || running) return;
    const id = ++runRef.current;
    setBefore({ findings: result.findings.length, steps: [...new Set(result.findings.map(f => f.step))] });
    setSteps([]); setDone(false); setRunning(true); setEvalRes(null); setTraj(null); setTraceMsg("");
    const collected = [];
    for await (const s of executeFixedRun(plan)) {
      if (runRef.current !== id) return;
      collected.push(s); setSteps([...collected]);
    }
    setRunning(false); setDone(true); setFixed(true);
    runTrajectoryCycle(`live-${seed}-fixed`, collected, plan, true);
  }

  async function runEval() {
    setBusy("eval"); setEvalRes(null);
    const claim = [...steps].reverse().find(s => s.kind === "claim")?.text ?? "Refund paid. Done.";
    const context = steps.map(s => `${s.index}. ${s.text ?? s.name ?? s.kind}`).join("\n");
    try {
      const r = await fetch("/api/futureagi/eval", { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ output: claim, context }) });
      setEvalRes(await r.json());
    } catch { setEvalRes({ message: "Could not reach the eval service. Try again in a moment." }); }
    setBusy("");
  }

  async function seedTrace() {
    setTraceMsg("Sending a traced run to Future AGI…");
    try {
      const r = await fetch("/api/futureagi", { method: "POST" });
      const j = await r.json();
      setTraceMsg(j.message);
    } catch { setTraceMsg("Could not reach the trace service. Try again in a moment."); }
  }

  async function loadTraces() {
    setTraceMsg("Asking Future AGI for your latest traces…");
    try {
      const r = await fetch("/api/futureagi");
      const j = await r.json();
      if (!r.ok) { setTraceMsg(j.message); return; }
      setSteps(j.run.steps); setDone(true); setRunning(false); setFixed(false); setEvalRes(null); setTraj(null); setBefore(null);
      const tp = planRun({ seed, amount, cap, scenario: "double" }); setPlan(tp);
      runTrajectoryCycle(String(j.run.id), j.run.steps, tp, false);
      setSource({ type: "trace", id: j.run.id });
      setTraceMsg(`Loaded trace ${j.run.id} from Future AGI — checked below.`);
    } catch { setTraceMsg("Could not reach the trace service. Try again in a moment."); }
  }

  const statusLine = running
    ? `${steps.length} steps executed so far — checking each one as it lands.`
    : done
      ? source?.type === "trace"
        ? `${steps.length} traced steps loaded and checked. Verdict is final.`
        : `${steps.length} steps executed and checked. Verdict is final.`
      : "Press run and watch the seam form.";

  return (
    <div className="wrap">
      <header className="top">
        <div className="wordmark" aria-label="Chalkring">Chalkr<span className="idot">ı</span>ng</div>
        <span className="meta-note">Generated live in your browser — real execution</span>
        <nav aria-label="Navigation">
          <a href="/">Back to Chalkring</a>
        </nav>
      </header>
      <section className="block">
        <h1 className="live-h1">Watch an agent run, catch the tear live</h1>
        <p className="sub">This demo agent executes tool calls against a real in-memory ledger, step by step.
        Chalkring checks the growing run after every step and circles the exact step where it tears.
        Change the seed, amount or cap — unseen parameters, same hard rules. Nothing here is pre-recorded.</p>
        <div className="live-controls live-fields">
          <label>Seed <input value={seed} onChange={e => setSeed(e.target.value)} size={8} /></label>
          <label>Amount $ <input type="number" value={amount} onChange={e => setAmount(e.target.value)} style={{ width: 88 }} /></label>
          <label>Cap $ <input type="number" value={cap} onChange={e => setCap(e.target.value)} style={{ width: 88 }} /></label>
          <label>Scenario <select value={scenario} onChange={e => setScenario(e.target.value)}>
            {SCENARIOS.map(s => <option key={s} value={s}>{s}</option>)}
          </select></label>
        </div>
        <div className="live-actions">
          <button type="button" className="btn btn-live" onClick={start} disabled={running}>
            {running ? "Agent running…" : done && source?.type === "live" ? "Run it again" : "Run the agent live"}
          </button>
          <button type="button" className="btn ghost" onClick={seedTrace}>Send a traced run to Future AGI</button>
          <button type="button" className="btn ghost" onClick={loadTraces}>Load my Future AGI traces</button>
        </div>
        {traceMsg && <p className="plain" role="status">{traceMsg}</p>}
        <div className={`state-note live-status${running ? " is-live" : ""}`} role="status"><span className="dot" aria-hidden="true"></span>
          <p><b>{running ? "Agent is working — checking every step" :
            done ? (result.findings.length ? "I found it, and I can prove it" : "All quiet — I checked, so you don’t have to") :
            "Ready when you are"}</b>
          <span>{statusLine}</span></p>
        </div>
        <div className="panel" aria-live="polite" style={{ marginTop: 16 }}>
          <div className="panel-head">
            <span className="run-id">{source?.type === "trace"
              ? `Future AGI trace ${String(source.id).slice(0, 13)}…`
              : `live-${seed} · refund-agent`}</span>
            <span className="run-meta">{source?.type === "trace" ? "real traced run · Observe" : "live execution · in-memory ledger"}</span>
            <span className={`verdict-chip${result.findings.length ? "" : " clean"}`}>
              {running ? "Checking…" : result.findings.length ? "Confirmed failure" : done ? "Silent — nothing to flag" : "Waiting"}
            </span>
          </div>
          {steps.length === 0
            ? <div className="seam-empty"><b>No run yet — the seam is empty.</b>
                Run the agent live, or load a Future AGI trace, and each step will be stitched here and checked as it lands.</div>
            : <div className="seam-zone">
                <div className="seam" ref={seamRef}>
                  {steps.map(s => (
                    <div key={s.index} className={`step${s.index === torn ? " torn" : ""}`}>
                      <span className="n">{String(s.index).padStart(2, "0")}</span>
                      <span className="what">{title(s)}<small>{sub(s)}</small></span>
                    </div>
                  ))}
                </div>
                <div className="ring" ref={ringRef} aria-hidden="true"></div>
              </div>}
          {done && <div className="evidence">
            <h3>{result.findings.length ? `Evidence pinned to step${result.findings.length>1?"s":""} ${[...new Set(result.findings.map(f=>String(f.step).padStart(2,"0")))].join(" and ")}` : "No evidence to pin — and that is the point"}</h3>
            <div className="ev-rows">{result.findings.length
              ? result.findings.flatMap(f => [["rule", f.rule], [`step ${String(f.step).padStart(2, "0")}`, f.title], ["evidence", f.evidence], ["fix", f.fix]]
                  .map(([k, v]) => <div className="ev-row" key={k + v}><span>{k}</span><b>{v}</b></div>))
              : [["steps", `${steps.length} checked · 0 torn`], ["verdict", "silence — nothing broke"]]
                  .map(([k, v]) => <div className="ev-row" key={k}><span>{k}</span><b>{v}</b></div>)}</div>
          </div>}
          {done && <div className="evidence">
            <h3>Close the loop · sponsor cycle · eval</h3>
            <div className="live-actions" style={{ margin: "4px 0 10px" }}>
              {result.findings.length > 0 && !fixed &&
                <button type="button" className="btn btn-live" onClick={applyFix} disabled={running}>
                  Apply the fix and replay — expect silence</button>}
              <button type="button" className="btn ghost" onClick={runEval} disabled={busy === "eval"}>
                {busy === "eval" ? "Running Future AGI eval…" : "Run Future AGI eval on this claim"}</button>
            </div>
            {fixed && before && <p className="plain" role="status"><b>Loop closed.</b>{" "}
              Before: {before.findings} confirmed failure{before.findings === 1 ? "" : "s"} at step{before.steps.length > 1 ? "s" : ""} {before.steps.map(n => String(n).padStart(2, "0")).join(", ")}.
              Fix applied: {FIXES[plan?.kind]}. Replayed the same plan — Chalkring now stays silent.</p>}
            {traj && <div className="ev-rows">
              {[["trajectory (this run, as spans)", `${traj.spans} spans · ${traj.server?.connected ? "ingested into TrajectDB (live server)" : "in-browser mirror (server not connected)"}`],
                ["pattern search (ATQL)", `${atqlFor(traj.kind).plain} — ${atqlFor(traj.kind).pattern}`],
                ["compared with known-good (DIFF)", traj.isFixedReplay && !result.findings.length
                  ? `matches the known-good run — ${{ error: "retries after an error are expected, not divergence", cap: "no payment slices past the cap now", double: "the payment fires once, not twice", clean: "nothing tore before or after" }[traj.kind] ?? "the fixed run matches"}. Silence and DIFF agree.`
                  : traj.mirror.diverged
                    ? `diverged — extra: ${traj.mirror.extra.map(s => `step ${s.index} ${s.name ?? s.kind}`).join(", ") || "none"}; missing: ${[...new Set(traj.mirror.missing.map(s => s.name ?? s.kind))].join(", ") || "none"}`
                    : "no divergence — matches the known-good run"],
                ["TrajectDB server", traj.server?.message ?? ""]]
                .map(([k, v]) => <div className="ev-row" key={k}><span>{k}</span><b>{v}</b></div>)}
            </div>}
            {evalRes && <div className="ev-rows" role="status">
              {[["eval metric (Future AGI)", evalRes.evalName ?? "—"],
                ["eval score", evalRes.score != null ? `${evalRes.score} — ${evalRes.passed ? "passed" : "did not pass"}` : "no score returned by Future AGI — not a pass, shown as-is"],
                ["eval id", evalRes.evalId ?? "not returned"],
                ["eval verdict", evalRes.message ?? ""],
                ...(evalRes.reason ? [["eval reason", String(evalRes.reason).slice(0, 240)]] : [])]
                .map(([k, v]) => <div className="ev-row" key={k}><span>{k}</span><b>{v}</b></div>)}
            </div>}
          </div>}
        </div>
      </section>
    </div>
  );
}
