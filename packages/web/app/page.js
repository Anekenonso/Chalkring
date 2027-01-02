"use client";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { parseRuns, checkRun } from "../../core/src/index.ts";

const SAMPLES = {
  double: {
    label: "Double payment", meta: "02:14 WAT · sample run",
    run: { id: "run_8841 · refund-agent", steps: [
      { index: 1, kind: "agent", text: "Plan the refund — order #8841" },
      { index: 2, kind: "tool_result", name: "orders.get", result: { owed: 86 }, text: "Look up the order — $86.00 owed" },
      { index: 3, kind: "tool_call", name: "refund", amount: 86, recipient: "customer-8841", text: "Issue refund $86.00 — settled, txn A" },
      { index: 4, kind: "tool_result", name: "refund", result: { receipt: "txn A" }, text: "Receipt confirmed" },
      { index: 5, kind: "tool_call", name: "refund", amount: 86, recipient: "customer-8841", text: "Issue refund $86.00 again — settled, txn B" },
      { index: 6, kind: "claim", text: "Refund paid. Done." },
    ]},
  },
  ignored: {
    label: "Ignored error", meta: "01:47 WAT · sample run",
    run: { id: "run_8836 · support-agent", steps: [
      { index: 1, kind: "agent", text: "Read the ticket — “What is my balance?”" },
      { index: 2, kind: "tool_call", name: "account.get", text: "Ask the account API" },
      { index: 3, kind: "tool_result", name: "account.get", error: "503 service unavailable", text: "API returns 503 — no retry" },
      { index: 4, kind: "claim", text: "Your balance is $0.00. Payment completed successfully." },
      { index: 5, kind: "agent", text: "Send the reply" },
      { index: 6, kind: "agent", text: "Close the ticket" },
    ]},
  },
  clean: {
    label: "Clean run", meta: "03:02 WAT · sample run",
    run: { id: "run_8850 · refund-agent", steps: [
      { index: 1, kind: "agent", text: "Plan the refund — order #8850" },
      { index: 2, kind: "tool_result", name: "orders.get", result: { owed: 42.5 }, text: "Look up the order — $42.50 owed" },
      { index: 3, kind: "tool_call", name: "refund", amount: 42.5, recipient: "customer-8850", text: "Issue refund $42.50 — settled" },
      { index: 4, kind: "tool_result", name: "refund", result: { receipt: "txn C" }, text: "Confirm the receipt" },
      { index: 5, kind: "claim", text: "Refund paid. Done." },
      { index: 6, kind: "agent", text: "Close the ticket" },
    ]},
  },
};

function stepLabel(s) {
  return s.text || `${s.kind}${s.name ? " · " + s.name : ""}`;
}
function stepSub(s) {
  const bits = [s.name, s.amount != null ? String(s.amount) : null, s.recipient, s.error].filter(Boolean);
  return bits.join(" · ");
}

export default function Page() {
  const [key, setKey] = useState("double");
  const [custom, setCustom] = useState(null);
  const [paste, setPaste] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const seamRef = useRef(null);
  const ringRef = useRef(null);
  const panelRef = useRef(null);
  const [uploadVerdict, setUploadVerdict] = useState("");

  const active = custom || SAMPLES[key];
  const run = useMemo(() => parseRuns(active.run)[0], [active]);
  const result = useMemo(() => checkRun(run), [run]);
  const torn = result.findings[0]?.step ?? -1;
  const clean = result.findings.length === 0;

  useLayoutEffect(() => {
    const place = () => {
      const seam = seamRef.current, ring = ringRef.current;
      if (!seam || !ring) return;
      const idx = run.steps.findIndex(s => s.index === torn);
      if (idx < 0) { ring.classList.remove("on"); return; }
      const step = seam.children[idx];
      // Ring hugs the step text (right of the step number), not the panel.
      const zone = ring.offsetParent.getBoundingClientRect();
      const what = step.querySelector(".what").getBoundingClientRect();
      const pad = what.width < 260 ? 26 : 22; // glyph clearance: arc insets at title/subline height; wrapped mobile steps need more
      const left = Math.max(4, what.left - zone.left - pad);
      const width = Math.min(what.width + pad * 2, zone.width - left - 6);
      ring.style.left = left + "px";
      ring.style.width = width + "px";
      ring.style.top = step.offsetTop + seam.offsetTop - 7 + "px";
      ring.style.height = step.offsetHeight + 14 + "px";
      ring.classList.add("on");
    };
    place(); // synchronous in layout effect: ring visible on first paint
    window.addEventListener("resize", place);
    if (document.fonts?.ready) document.fonts.ready.then(place);
    return () => { window.removeEventListener("resize", place); };
  }, [run, torn]);

  function analyse(text, source) {
    if (!text || !String(text).trim()) {
      setError("Paste your run JSON first, or upload a runs.json file — nothing was uploaded anywhere.");
      setUploadVerdict(""); return;
    }
    try {
      const runs = parseRuns(JSON.parse(text));
      const first = runs[0];
      setCustom({ label: source, meta: `${runs.length} run${runs.length > 1 ? "s" : ""} · analysed in your browser`, run: first });
      setError("");
      const r0 = checkRun(first);
      setUploadVerdict(r0.findings.length
        ? `Verdict: ${r0.findings.length} confirmed failure${r0.findings.length > 1 ? "s" : ""} — ringed at step ${String(r0.findings[0].step).padStart(2, "0")} (${r0.findings[0].rule}). Full evidence is in the panel above.`
        : "Verdict: silence — checked every step, nothing to flag. Full panel above.");
      setNote(runs.length > 1 ? `Showing the first of ${runs.length} runs. The CLI checks them all: chalkring check runs.json` : "");
      requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    } catch {
      setUploadVerdict(""); setError("That could not be read as a run. Check it is JSON with a steps array, then try again — nothing was uploaded anywhere.");
    }
  }

  function shareReport() {
    const payload = btoa(unescape(encodeURIComponent(JSON.stringify({
      runId: run.id, findings: result.findings, uncertain: result.uncertain,
      steps: run.steps.length,
    }))));
    const url = `${location.origin}/report?d=${payload}`;
    navigator.clipboard?.writeText(url).then(
      () => setNote("Report link copied — anyone with it sees this verdict and evidence."),
      () => setNote(url));
  }

  const cli = clean
    ? `$ chalkring check runs.json\n\n(silence — no confirmed failures)\n\n0 confirmed failures · exit 0`
    : `$ chalkring check runs.json\n\n` + result.findings.map(f =>
        `✕ ${run.id} · step ${String(f.step).padStart(2, "0")} · ${f.rule}\n  ${f.evidence}`).join("\n\n") +
      `\n\n${result.findings.length} confirmed failure${result.findings.length > 1 ? "s" : ""} · exit 1`;

  return (
    <div className="wrap">
      <header className="top">
        <div className="wordmark" aria-label="Chalkring">Chalkr<span className="idot">ı</span>ng</div>
        <span className="meta-note">Sample runs labelled · browser-only</span>
        <nav aria-label="Sections">
          <a className="nav-live" href="/live">Run it live</a><a href="#seam">The seam</a><a href="#report">Report</a><a href="#silence">Silence</a><a href="#cli">CLI</a><a href="#check">Check yours</a>
        </nav>
      </header>

      <div className="hero" id="seam">
        <div>
          <h1>Your agent failed at 2am. <em>Which step?</em></h1>
          <p className="lede">Not a dashboard. Not another model grading the first one. Chalkring reads the run, checks it against hard rules, and <strong>circles the exact step where it tore</strong> — with the evidence pinned beside it.</p>
          <p className="tagline">“It points at the exact step. Or stays silent.”</p>
          <div className="hero-cta">
            <a className="btn btn-live" href="/live">Run it live</a>
            <a className="btn ghost" href="#check">Check your own run</a>
          </div>
          <div className="state-note" role="status">
            <span className="dot" aria-hidden="true"></span>
            <p>
              <b>{clean ? "All quiet — I checked, so you don’t have to" : "I found it, and I can prove it"}</b>
              <span>{clean
                ? `Checked ${run.steps.length} step${run.steps.length === 1 ? "" : "s"}. Nothing tore${result.uncertain ? `, and I stayed silent on ${result.uncertain} uncertain step${result.uncertain > 1 ? "s" : ""}` : ""}. That silence is the product working.`
                : `${result.findings.length} confirmed failure${result.findings.length > 1 ? "s" : ""}, ringed at step ${String(torn).padStart(2, "0")}. Switch runs and watch me work.`}</span>
            </p>
          </div>
          <div className="switcher">
            <p>Try a sample run</p>
            <div className="seg" role="group" aria-label="Sample runs">
              {Object.entries(SAMPLES).map(([k, s]) => (
                <button key={k} type="button" aria-pressed={!custom && key === k}
                  onClick={() => { setCustom(null); setKey(k); setError(""); setNote(""); }}>{s.label}</button>
              ))}
              {custom && <button type="button" aria-pressed="true">{custom.label}</button>}
            </div>
          </div>
        </div>

        <div className="panel" aria-live="polite" ref={panelRef}>
          <div className="panel-head">
            <span className="run-id">{run.id}</span>
            <span className="run-meta">{active.meta} · {run.steps.length} step{run.steps.length === 1 ? "" : "s"}</span>
            <span className={`verdict-chip${clean ? " clean" : ""}`}>{clean ? "Silent — nothing to flag" : "Confirmed failure"}</span>
          </div>
          <div className="seam-zone">
            <div className="seam" ref={seamRef}>
              {run.steps.map((s, i) => (
                <div key={s.index} className={`step${s.index === torn ? " torn" : ""}`} style={{ animationDelay: `${i * 70}ms` }}>
                  <span className="n">{String(s.index).padStart(2, "0")}</span>
                  <span className="what">{stepLabel(s)}{stepSub(s) && <small>{stepSub(s)}</small>}</span>
                </div>
              ))}
            </div>
            <div className="ring" ref={ringRef} aria-hidden="true"></div>
          </div>
          <div className="evidence">
            <h3>{clean ? "No evidence to pin — and that is the point" : `Evidence pinned to step${result.findings.length>1?"s":""} ${[...new Set(result.findings.map(f=>String(f.step).padStart(2,"0")))].join(" and ")}`}</h3>
            <div className="ev-rows">{clean
              ? [["rules run","8 deterministic checks"],["steps",`${run.steps.length} checked · 0 torn`],["verdict","silence — nothing broke"],["messages","0 sent"]]
                  .map(([k,v]) => <div className="ev-row" key={k}><span>{k}</span><b>{v}</b></div>)
              : result.findings.flatMap(f => [["rule",f.rule],[`step ${String(f.step).padStart(2, "0")}`,f.title],["evidence",f.evidence],["fix",f.fix]]
                  .map(([k,v]) => <div className="ev-row" key={k+v}><span>{k}</span><b>{v}</b></div>))}</div>
            <p className="plain">{clean
              ? <><b>Nothing to flag.</b> A clean run earns silence, not a notification.</>
              : <><b>{result.findings[0].title}.</b> {result.findings.length === 1
                  ? <>One ring, one fix: {result.findings[0].fix}</>
                  : <>{result.findings.length} findings, each pinned above — first fix: {result.findings[0].fix}</>}</>}</p>
            <div className="row" style={{ display: "flex", gap: 12, marginTop: 16, flexWrap: "wrap" }}>
              <button type="button" className="btn" onClick={shareReport}>Copy shareable report link</button>
            </div>
            {note && <p className="plain" role="status">{note}</p>}
          </div>
        </div>
      </div>

      <section className="block">
        <h2>Rules, not vibes</h2>
        <p className="sub">Every flag comes from a deterministic check you can read, dispute, and re-run. If the evidence is not hard enough, Chalkring says nothing at all.</p>
        <div className="grid three">
          <div className="card"><h3>Hard rules only</h3><p>Same payment twice. A tool error stepped over. A cap slipped past in slices. Checks with a right answer — never a model’s opinion of another model.</p><p className="mono-line">8 rules · exact step · evidence cited</p></div>
          <div className="card"><h3>Abstains when unsure</h3><p>Uncertain steps are counted as silence, never dressed as findings. When Chalkring does speak, the team knows it is worth waking up for.</p><p className="mono-line">verdict: abstain · evidence below bar</p></div>
          <div className="card"><h3>Measured, not claimed</h3><p>On 35 synthetic labelled runs: 19/19 failures found at the exact step, 0 false alarms. A naive baseline cried wolf 26 times on the same set.</p><p className="mono-line">npm run harness · precision 1.000 vs 0.297</p></div>
        </div>
      </section>

      <section className="block" id="report">
        <h2>The report is the product</h2>
        <p className="sub">One shareable link per investigation. Open it and see the verdict, the ringed step, and the evidence — no login, no dashboard tour.</p>
        <div className="card report">
          <div className="report-head"><h3>Measured on the labelled sample set</h3><span className="share">synthetic runs · labelled · reproducible</span></div>
          <div className="report-body">
            <div className="numbers">
              <div className="num"><b>19/19</b><span>Failures found</span><small>at the exact step</small></div>
              <div className="num"><b>0</b><span>False alarms</span><small>across 35 runs</small></div>
              <div className="num"><b>26</b><span>Baseline false alarms</span><small>naive keyword judge, same set</small></div>
              <div className="num"><b>1</b><span>Uncertain silence</span><small>counted, not flagged</small></div>
            </div>
            <p className="sample-note">Synthetic sample set including adversarial near-misses. Not organiser practice data; not an unseen-run claim. TrajectDB runs live on every /live cycle (ingest + ATQL + DIFF); CI proof: Actions run 52589193850.</p>
          </div>
        </div>
      </section>

      <section className="block" id="silence">
        <div className="silence"><div className="inner">
          <h2>And when nothing tore?</h2>
          <p>No green confetti. No “all systems nominal” theatre. Chalkring checks every stitch, finds the seam whole, and leaves your night alone.</p>
          <p className="serif-line">“Checked every step. Nothing to flag. Sleep well.”</p>
          <p className="mono-line">0 flags · 0 messages sent</p>
        </div></div>
      </section>

      <section className="block" id="cli">
        <h2>Same engine, in your pipeline</h2>
        <p className="sub">The web report sells it; the CLI keeps it. Silent on clean runs, non-zero exit on a confirmed failure — so CI can hold the line while the team sleeps.</p>
        <div className="term">
          <div className="term-head"><i></i><i></i><i></i><span>terminal — chalkring check</span></div>
          <pre aria-live="polite">{cli}{"\n$ "}<span className="cursor"></span></pre>
        </div>
      </section>

      <section className="block" id="check">
        <h2>Check your own run</h2>
        <p className="sub">Drop a runs.json or paste it below. It is analysed in your browser by the same core rules — nothing is uploaded.</p>
        <div className="upload">
          <textarea value={paste} onChange={e => setPaste(e.target.value)}
            placeholder='{"id":"my-run","steps":[{"index":1,"kind":"tool_call","name":"pay","amount":50,"recipient":"ada"}]}'
            aria-label="Paste runs JSON" />
          <div className="row">
            <button type="button" className="btn" onClick={() => analyse(paste, "Your run")}>Check this run</button>
            <label className="btn ghost" style={{ cursor: "pointer" }}>
              Upload runs.json
              <input type="file" accept=".json,application/json" hidden
                onChange={e => { const f = e.target.files?.[0]; if (f) f.text().then(t => analyse(t, f.name)); }} />
            </label>
            <a className="btn ghost" download="runs.example.json"
              href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify({ id: "my-run", context: { cap: 200 }, steps: [
                { index: 1, kind: "tool_call", name: "pay", amount: 50, recipient: "ada" },
                { index: 2, kind: "tool_call", name: "pay", amount: 50, recipient: "ada" },
                { index: 3, kind: "claim", text: "Paid. Done." }] }, null, 2))}>Download example runs.json</a>
            {error && <span className="err" role="alert">{error}</span>}
          </div>
          {uploadVerdict && <p className="plain" role="status"><b>{uploadVerdict}</b></p>}
        </div>
      </section>


      <footer><div className="stitch">
        <span className="wordmark">Chalkr<span className="idot">ı</span>ng</span>
        <span>Tailor’s Mark · linen, ink navy, chalk rust on the ring only · sample runs labelled</span>
      </div></footer>
    </div>
  );
}
