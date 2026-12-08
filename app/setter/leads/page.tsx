import { loadLeads, leadStageCounts } from "@/lib/setter/leads";
import { formatPhone, sourceLabel } from "@/lib/setter/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leads" };

const STAGE_LABEL: Record<string, string> = {
  new_lead: "New", attempt_1: "Attempt 1", attempt_2: "Attempt 2", attempt_3: "Attempt 3",
  stale: "Stale", follow_up: "Follow up", call_back: "Call back", appt_scheduled: "Test booked",
  needs_new_time: "Needs new time", tested: "Tested", agreement_sent: "Agreement sent",
  sold: "Sold", installed: "Installed", lost: "Lost",
};

export default async function LeadsPage() {
  let rows, counts: Record<string, number>;
  try {
    [rows, counts] = await Promise.all([loadLeads(), leadStageCounts()]);
  } catch (e) {
    return (<><h1>Leads</h1><p className="error">Could not load leads: {(e as Error).message}</p></>);
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <>
      <div className="page-head">
        <h1>Leads</h1>
        <div className="page-actions"><a className="btn-outline page-btn" href="/setter">Call list</a></div>
      </div>
      <p className="muted setter-counts"><b>{total}</b> leads</p>
      {rows.length === 0 ? (
        <p className="empty">No leads yet. They load from the AquaReport API and from Facebook / GoHighLevel.</p>
      ) : (
        <table className="leads-table">
          <thead><tr><th>Name</th><th>Phone</th><th>Stage</th><th>Source</th><th>Address</th></tr></thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.id}>
                <td className="strong">{l.name}</td>
                <td className="num">{formatPhone(l.phone)}</td>
                <td><span className="pill-stage">{STAGE_LABEL[l.stage] ?? l.stage}</span></td>
                <td>{sourceLabel(l.source, l.sourceDetail)}</td>
                <td className="muted">{l.address ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
