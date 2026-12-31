"use client";
import { useRef, useState } from "react";
import { parseRuns, checkRun } from "../../../core/src/index.ts";
import { executeRun, planRun, SCENARIOS } from "./generator.js";

export default function LivePage() {
  const [seed, setSeed] = useState("8841");
  const [amount, setAmount] = useState(86);
  const [cap, setCap] = useState(200);
  const [scenario, setScenario] = useState("auto");
  const [steps, setSteps] = useState([]);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [traceMsg, setTraceMsg] = useState("");
  const runRef = useRef(0);

  const run = steps.length ? parseRuns({ id: `live-${seed}`, steps, cap: Number(cap) })[0] : null;
  const result = run ? checkRun(run) : { findings: [], uncertain: 0 };
  const torn = result.findings[0]?.step ?? -1;

  async function start() {
    const id = ++runRef.current;
    setSteps([]); setDone(false); setRunning(true);
    const plan = planRun({ seed, amount, cap, scenario });
    for await (const s of executeRun(plan)) {
      if (runRef.current !== id) return;
      setSteps(prev => [...prev, s]);
    }
    setRunning(false); setDone(true);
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
      setSteps(j.run.steps); setDone(true);
      setTraceMsg(`Loaded trace ${j.run.id} from Future AGI — checked below.`);
    } catch { setTraceMsg("Could not reach the trace service. Try again in a moment."); }
  }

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
        <h1>Watch an agent run, catch the tear live</h1>
        <p className="sub">This demo agent executes tool calls against a real in-memory ledger, step by step.
        Chalkring checks the growing run after every step. Change the seed, amount or cap — unseen
        parameters, same hard rules. Nothing here is pre-recorded.</p>
        <div className="live-controls">
          <label>Seed <input value={seed} onChange={e => setSeed(e.target.value)} size={8} /></label>
          <label>Amount $ <input type="number" value={amount} onChange={e => setAmount(e.target.value)} style={{ width: 88 }} /></label>
          <label>Cap $ <input type="number" value={cap} onChange={e => setCap(e.target.value)} style={{ width: 88 }} /></label>
          <label>Scenario <select value={scenario} onChange={e => setScenario(e.target.value)}>
            {SCENARIOS.map(s => <option key={s} value={s}>{s}</option>)}
          </select></label>
          <button type="button" className="btn" onClick={start} disabled={running}>
            {running ? "Agent running…" : done ? "Run it again" : "Run the agent live"}
          </button>
          <button type="button" className="btn ghost" onClick={seedTrace}>Send a traced run to Future AGI</button>
          <button type="button" className="btn ghost" onClick={loadTraces}>Load my Future AGI traces</button>
        </div>
        {traceMsg && <p className="plain" role="status">{traceMsg}</p>}
        <div className={`state-note${running ? " is-live" : ""}`} role="status"><span className="dot" aria-hidden="true"></span>
          <p><b>{running ? "Agent is working — checking every step" :
            done ? (result.findings.length ? "I found it, and I can prove it" : "All quiet — I checked, so you don’t have to") :
            "Ready when you are"}</b>
          <span>{steps.length ? `${steps.length} steps executed so far.` : "Press run and watch the seam form."}</span></p>
        </div>
        <div className="panel" aria-live="polite" style={{ marginTop: 16 }}>
          <div className="panel-head">
            <span className="run-id">live-{seed} · refund-agent</span>
            <span className={`verdict-chip${result.findings.length ? "" : " clean"}`}>
              {running ? "Checking…" : result.findings.length ? "Confirmed failure" : done ? "Silent — nothing to flag" : "Waiting"}
            </span>
          </div>
          <div className="seam">
            {steps.map(s => (
              <div key={s.index} className={`step${s.index === torn ? " torn" : ""}`}>
                <span className="n">{String(s.index).padStart(2, "0")}</span>
                <span className="what">{s.text}{s.name && <small>{s.name}{s.amount != null ? ` · ${s.amount}` : ""}{s.error ? ` · ${s.error}` : ""}</small>}</span>
              </div>
            ))}
          </div>
          {done && <div className="evidence">
            <h3>{result.findings.length ? `Evidence pinned to step ${String(torn).padStart(2, "0")}` : "No evidence to pin — and that is the point"}</h3>
            <pre>{result.findings.length
              ? result.findings.map(f => `rule        ${f.rule}\nstep ${String(f.step).padStart(2, "0")}     ${f.title}\nevidence    ${f.evidence}\nfix         ${f.fix}`).join("\n\n")
              : `steps       ${steps.length} checked · 0 torn\nverdict     silence — nothing broke`}</pre>
          </div>}
        </div>
      </section>
    </div>
  );
}
