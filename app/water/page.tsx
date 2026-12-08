import { loadReports } from "@/lib/water/reports";

export const dynamic = "force-dynamic";
export const metadata = { title: "Water reports" };

const color = (s: number | null) => (s == null ? "#8496b4" : s < 40 ? "#EB0D28" : s < 70 ? "#E8820B" : "#17a673");

export default async function WaterPage() {
  let rows;
  try {
    rows = await loadReports();
  } catch (e) {
    return (<><h1>Water reports</h1><p className="error">Could not load reports: {(e as Error).message}</p></>);
  }
  return (
    <>
      <div className="page-head">
        <h1>Water reports</h1>
        <div className="page-actions"><a className="btn-primary page-btn" href="/water/new">+ New report</a></div>
      </div>
      {rows.length === 0 ? (
        <p className="empty">No water reports yet. Start one from the in-home test.</p>
      ) : (
        <table className="leads-table">
          <thead><tr><th>#</th><th>Customer</th><th>Address</th><th className="num">Score</th><th>Tested</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.token}>
                <td className="muted">{r.number}</td>
                <td className="strong">{r.customerName ?? "—"}</td>
                <td className="muted">{r.address ?? "—"}</td>
                <td className="num"><b style={{ color: color(r.score) }}>{r.score ?? "—"}</b></td>
                <td className="muted">{r.testedAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</td>
                <td><a className="btn-outline page-btn" href={`/r/${r.token}`}>Open</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
