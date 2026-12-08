/**
 * Who to call now, in order — the same rule AquaReport's setter cockpit used:
 *   1. people who reached out (called, left a voicemail or texted) since our last try
 *   2. leads that came in within the hour (speed to lead)
 *   3. promised call backs that are due
 *   4. the rest of the brand-new leads
 *   5. next tries that are due
 * Within a bucket, oldest wait first — except fresh leads (newest first).
 * Anything not yet due ("later") and anything closed is left out of the now-list.
 */
export type CallListLead = {
  id: string;
  stage: string;
  createdAt: Date;
  lastAttemptAt: Date | null;
  lastInboundAt: Date | null;
  callBackAt: Date | null;
  nextTryAt: Date | null;
};

export const CLOSED = new Set(["appt_scheduled", "tested", "agreement_sent", "sold", "installed", "lost"]);
const HOUR = 60 * 60 * 1000;

/** Bucket 1-5 (lower = call sooner), or null when the lead isn't due now. */
export function bucketOf(lead: CallListLead, now: Date): number | null {
  if (CLOSED.has(lead.stage)) return null;
  if (lead.lastInboundAt && (!lead.lastAttemptAt || lead.lastInboundAt > lead.lastAttemptAt)) return 1;
  const neverTried = lead.lastAttemptAt === null;
  if (neverTried && now.getTime() - lead.createdAt.getTime() <= HOUR) return 2;
  if (lead.callBackAt && lead.callBackAt <= now) return 3;
  if (neverTried) return 4;
  if (lead.nextTryAt && lead.nextTryAt <= now) return 5;
  return null; // waiting — "later"
}

function sortKey(lead: CallListLead, bucket: number): number {
  switch (bucket) {
    case 1: return lead.lastInboundAt!.getTime();
    case 2: return -lead.createdAt.getTime(); // newest fresh lead first
    case 3: return lead.callBackAt!.getTime();
    case 4: return lead.createdAt.getTime();
    default: return lead.nextTryAt!.getTime();
  }
}

export function buildCallList<T extends CallListLead>(leads: T[], now: Date): { now: T[]; later: number; booked: number } {
  const ranked: { lead: T; bucket: number; key: number }[] = [];
  let later = 0;
  let booked = 0;
  for (const lead of leads) {
    if (CLOSED.has(lead.stage)) {
      if (lead.stage === "appt_scheduled") booked++;
      continue;
    }
    const bucket = bucketOf(lead, now);
    if (bucket === null) { later++; continue; }
    ranked.push({ lead, bucket, key: sortKey(lead, bucket) });
  }
  ranked.sort((a, b) => a.bucket - b.bucket || a.key - b.key);
  return { now: ranked.map((r) => r.lead), later, booked };
}

/** The one-line reason a lead is where it is, shown under the name. */
export function reasonFor(lead: CallListLead, now: Date): string {
  const b = bucketOf(lead, now);
  switch (b) {
    case 1: return "Reached out since our last try";
    case 2: return "Brand-new lead — call now";
    case 3: return "Promised call back is due";
    case 4: {
      const days = Math.floor((now.getTime() - lead.createdAt.getTime()) / (24 * HOUR));
      return days > 1 ? `Old lead, never called. Came in ${days} days ago` : "New lead, never called";
    }
    case 5: return "Next try is due";
    default: return lead.stage === "appt_scheduled" ? "Test booked" : "Waiting — not due yet";
  }
}
