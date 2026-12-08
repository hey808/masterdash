/**
 * Setter board metrics, defined the way AquaReport showed them:
 *  - Dials: outbound calls placed from the app plus calls logged from the dialer.
 *  - Good dial: 1:15 (75s) or longer. Booked % = tests booked per good dial.
 *  - Time to first call: median wait from a new lead arriving to its first call;
 *    imported lists are left out.
 *  - Sold per test ran: appointments that ran and closed.
 */
export const GOOD_DIAL_SECONDS = 75;

export type BoardCall = { leadId: string; setterId: string | null; direction: string; startedAt: Date; durationSeconds: number };
export type BoardLead = { id: string; createdAt: Date; isListImport: boolean };
export type BoardAppt = { repId: string | null; bookedById: string | null; createdAt: Date; ranAt: Date | null; status: string; result: string | null };
export type Range = { from: Date; to: Date };

const inRange = (d: Date, r: Range) => d >= r.from && d < r.to;

export function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export type SetterRow = { dials: number; good: number; booked: number };
export type RepRow = { scheduled: number; ran: number; sold: number; noSale: number; followUp: number };

export function board(range: Range, leads: BoardLead[], calls: BoardCall[], appts: BoardAppt[]) {
  const dials = calls.filter((c) => c.direction === "outbound" && inRange(c.startedAt, range));
  const goodDials = dials.filter((c) => c.durationSeconds >= GOOD_DIAL_SECONDS);
  const booked = appts.filter((a) => inRange(a.createdAt, range));
  const newLeads = leads.filter((l) => inRange(l.createdAt, range));

  // First outbound call per lead, for time-to-first-call.
  const firstCall = new Map<string, number>();
  for (const c of calls) {
    if (c.direction !== "outbound") continue;
    const t = c.startedAt.getTime();
    const prev = firstCall.get(c.leadId);
    if (prev === undefined || t < prev) firstCall.set(c.leadId, t);
  }
  const waits = newLeads
    .filter((l) => !l.isListImport && firstCall.has(l.id))
    .map((l) => (firstCall.get(l.id)! - l.createdAt.getTime()) / 1000);

  const ranTests = appts.filter((a) => a.ranAt != null && inRange(a.ranAt, range));
  const sold = ranTests.filter((a) => a.result === "sold");

  const setters = new Map<string, SetterRow>();
  const setterRow = (id: string) => setters.get(id) ?? setters.set(id, { dials: 0, good: 0, booked: 0 }).get(id)!;
  for (const c of dials) if (c.setterId) { const r = setterRow(c.setterId); r.dials++; if (c.durationSeconds >= GOOD_DIAL_SECONDS) r.good++; }
  for (const a of booked) if (a.bookedById) setterRow(a.bookedById).booked++;

  const reps = new Map<string, RepRow>();
  for (const a of appts) {
    if (!a.repId || !inRange(a.createdAt, range)) continue;
    const r = reps.get(a.repId) ?? reps.set(a.repId, { scheduled: 0, ran: 0, sold: 0, noSale: 0, followUp: 0 }).get(a.repId)!;
    r.scheduled++;
    if (a.ranAt != null) {
      r.ran++;
      if (a.result === "sold") r.sold++; else if (a.result === "no_sale") r.noSale++; else if (a.result === "follow_up") r.followUp++;
    }
  }

  return {
    dials: dials.length,
    goodDials: goodDials.length,
    testsBooked: booked.length,
    bookedPerGoodDial: goodDials.length ? booked.length / goodDials.length : null,
    newLeads: newLeads.length,
    medianSecondsToFirstCall: median(waits),
    sold: sold.length,
    testsRan: ranTests.length,
    soldPerTestRan: ranTests.length ? sold.length / ranTests.length : null,
    setters: [...setters.entries()].map(([id, v]) => ({ id, ...v })),
    reps: [...reps.entries()].map(([id, v]) => ({ id, ...v })),
  };
}
