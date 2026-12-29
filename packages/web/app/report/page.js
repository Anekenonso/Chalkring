"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

function Report() {
  const params = useSearchParams();
  let data = null;
  try {
    data = JSON.parse(decodeURIComponent(escape(atob(params.get("d") || ""))));
  } catch { data = null; }
  if (!data) return (
    <div className="wrap"><section className="block">
      <h2>This report link is incomplete.</h2>
      <p className="sub">Ask whoever sent it to copy a fresh link from Chalkring, or <a href="/">check a run yourself</a>.</p>
    </section></div>
  );
  const clean = !data.findings?.length;
  return (
    <div className="wrap">
      <header className="top">
        <div className="wordmark">Chalkr<span className="idot">ı</span>ng</div>
        <span className="mock-pill">Shared report</span>
        <nav><a href="/">Check a run</a></nav>
      </header>
      <section className="block">
        <h2>{clean ? "Nothing tore on this run." : "Here is where it tore."}</h2>
        <p className="sub">{data.runId} · {data.steps} steps checked
          {data.uncertain ? ` · stayed silent on ${data.uncertain} uncertain step${data.uncertain > 1 ? "s" : ""}` : ""}.</p>
        <div className="card report"><div className="report-body">
          {clean
            ? <p className="plain"><b>No confirmed failures.</b> Chalkring stayed silent — that is the product working.</p>
            : <table className="ev"><thead><tr><th>Step</th><th>Rule</th><th>Evidence</th><th>Fix</th></tr></thead>
                <tbody>{data.findings.map((f, i) => (
                  <tr key={i}><td className="mono">{String(f.step).padStart(2, "0")}</td>
                    <td className="mono">{f.rule}</td><td>{f.evidence}</td><td>{f.fix}</td></tr>
                ))}</tbody></table>}
          <p className="sample-note">Deterministic checks, exact step, evidence cited. No LLM judge required.</p>
        </div></div>
      </section>
      <footer><div className="stitch">
        <span className="wordmark">Chalkr<span className="idot">ı</span>ng</span>
        <span>It points at the exact step. Or stays silent.</span>
      </div></footer>
    </div>
  );
}

export default function Page() {
  return <Suspense><Report /></Suspense>;
}
