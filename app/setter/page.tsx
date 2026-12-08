import { loadCallList } from "@/lib/setter/leads";
import CallList from "./CallList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Call list" };

export default async function SetterPage() {
  let data;
  try {
    data = await loadCallList();
  } catch (e) {
    return (
      <>
        <h1>Leads to work</h1>
        <p className="error">Could not load the call list: {(e as Error).message}</p>
      </>
    );
  }
  // Only the fields the client needs (no raw Date objects across the boundary).
  const leads = data.now.map((l) => ({
    id: l.id, name: l.name, phone: l.phone, source: l.source, sourceDetail: l.sourceDetail,
    address: l.address, stage: l.stage, isListImport: l.isListImport, reason: l.reason,
  }));

  return (
    <>
      <div className="page-head">
        <h1>Leads to work</h1>
        <div className="page-actions">
          <a className="btn-outline page-btn" href="/setter/board">Board</a>
          <a className="btn-outline page-btn" href="/setter/leads">All leads</a>
        </div>
      </div>
      <p className="muted setter-counts">
        <b>{data.now.length}</b> to call now · {data.later} later · {data.booked} booked
      </p>
      <p className="setter-rule">
        Who to call now, in order: people who reached out since our last try, leads in within the hour,
        promised call backs, the rest of the brand-new leads, then next tries that are due.
      </p>
      <CallList leads={leads} />
    </>
  );
}
