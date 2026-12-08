import { loadBoard } from "@/lib/setter/board-data";
import { todayET } from "@/lib/dates";

export const dynamic = "force-dynamic";
export const metadata = { title: "Board" };

const pct = (n: number | null) => (n == null ? "—" : `${Math.round(n * 100)}%`);
const dur = (s: number | null) => (s == null ? "—" : s < 90 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`);

export default async function BoardPage() {
  const today = todayET();
  const to = new Date(`${today}T23:59:59Z`);
  const from = new Date(to.getTime() - 7 * 24 * 60 * 60 * 1000);
  let b;
  try {
    b = await loadBoard(from, to);
  } catch (e) {
    return (<><h1>Board</h1><p className="error">Could not load the board: {(e as Error).message}</p></>);
  }

  return (
    <>
      <div className="page-head">
        <h1>Board</h1>
        <div className="page-actions"><a className="btn-outline page-btn" href="/setter">Call list</a></div>
      </div>
      <p className="muted setter-counts">Last 7 days</p>
      <div className="home-stats">
        <Big label="Dials" value={String(b.dials)} note="placed this week" />
        <Big label="Good dials" value={String(b.goodDials)} note="1:15 or longer" />
        <Big label="Tests booked" value={String(b.booked)} note="from calls" />
        <Big label="Booked / good dial" value={pct(b.bookedPerGoodDial)} />
        <Big label="Time to first call" value={dur(b.medianSecondsToFirstCall)} note="median · imported lists excluded" />
        <Big label="Sold / test ran" value={pct(b.soldPerSit)} note={`${b.sold} of ${b.sits} sits`} />
      </div>

      <div className="home-boards">
        <section className="board">
          <h2 className="section">By setter</h2>
          {b.setters.length === 0 ? <p className="empty">No dials logged yet.</p> : (
            <table><thead><tr><th>Setter</th><th className="num">Dials</th><th className="num">Good</th><th className="num">Booked</th></tr></thead>
              <tbody>{b.setters.map((s) => <tr key={s.name}><td>{s.name}</td><td className="num">{s.dials}</td><td className="num">{s.good}</td><td className="num strong">{s.booked}</td></tr>)}</tbody>
            </table>
          )}
        </section>
        <section className="board">
          <h2 className="section">By rep (sits)</h2>
          {b.reps.length === 0 ? <p className="empty">No sits recorded yet.</p> : (
            <table><thead><tr><th>Rep</th><th className="num">Sits</th><th className="num">Sold</th><th className="num">Declined</th><th className="num">Resched</th></tr></thead>
              <tbody>{b.reps.map((r) => <tr key={r.name}><td>{r.name}</td><td className="num">{r.sits}</td><td className="num strong">{r.sold}</td><td className="num">{r.declined}</td><td className="num">{r.rescheduled}</td></tr>)}</tbody>
            </table>
          )}
        </section>
      </div>
    </>
  );
}

function Big({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="big-stat">
      <span className="label">{label}</span>
      <span className="value">{value}</span>
      {note && <span className="note">{note}</span>}
    </div>
  );
}
