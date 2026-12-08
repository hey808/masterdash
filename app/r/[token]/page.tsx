import { loadReportByToken } from "@/lib/water/reports";
import { COMPANY } from "@/lib/agreement-terms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your Water Report" };

const band = (s: number) => (s < 40 ? "Poor — treatment recommended" : s < 70 ? "Fair — worth improving" : "Good");
const color = (s: number) => (s < 40 ? "#EB0D28" : s < 70 ? "#E8820B" : "#17a673");

export default async function PublicReport({ params }: { params: { token: string } }) {
  const r = await loadReportByToken(params.token);
  if (!r) return <div className="wr-public"><h1>Report not found</h1><p className="muted">This link may have expired.</p></div>;
  const s = r.score ?? 0;
  const c = color(s);

  return (
    <div className="wr-public">
      <header className="wr-top">
        <div>
          <div className="wr-brand">CLEAR FLOW WATER USA</div>
          <h1>Your Water Report</h1>
          <p className="muted">{r.address ?? r.customerName ?? ""}{r.utilityName ? ` · ${r.utilityName}` : ""}</p>
        </div>
      </header>

      <section className="wr-scorecard">
        <div className="wr-ring" style={{ background: `conic-gradient(${c} ${s * 3.6}deg, #e9eff8 0)` }}>
          <div className="wr-ring-in" style={{ color: c }}><b>{s}</b><span>/ 100</span></div>
        </div>
        <div>
          <div className="wr-label">ClearFlow Water Score</div>
          <div className="wr-band" style={{ color: c }}>{band(s)}</div>
          {r.waterSource && <div className="muted">{r.waterSource === "well" ? "Well water" : "City water"}</div>}
        </div>
      </section>

      <h2 className="section">What we found</h2>
      <div className="wr-readings">
        {r.readings.map((rd, i) => (
          <div className="wr-reading" key={i}>
            <div className="wr-rd-name">{rd.analyte}</div>
            <div className="wr-bar"><i style={{ width: `${rd.guidelineValue ? Math.min(100, (rd.value / rd.guidelineValue) * 100) : rd.overGuideline ? 100 : 30}%`, background: rd.overGuideline ? "#EB0D28" : "#087DFC" }} /></div>
            <div className="wr-rd-val">{rd.value} {rd.unit}</div>
            <div className="wr-rd-note muted">{rd.overGuideline ? "Over" : "Within"} guideline{rd.guidelineValue != null ? ` (${rd.guidelineValue} ${rd.unit})` : ""}{rd.guidelineLabel ? ` · ${rd.guidelineLabel}` : ""}</div>
          </div>
        ))}
      </div>

      {r.notes && <><h2 className="section">Notes from your technician</h2><p>{r.notes}</p></>}

      <footer className="wr-foot">
        <p>Prepared by {COMPANY.name}. Questions? {COMPANY.phone ?? ""}</p>
        <p className="muted">Report #{r.number} · tested {r.testedAt.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</p>
      </footer>
    </div>
  );
}
