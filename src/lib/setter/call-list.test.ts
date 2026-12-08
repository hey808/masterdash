import { describe, expect, it } from "vitest";
import { buildCallList, bucketOf, reasonFor, type CallListLead } from "./call-list";

const now = new Date("2026-12-08T15:00:00Z");
const ago = (min: number) => new Date(now.getTime() - min * 60_000);
const lead = (id: string, p: Partial<CallListLead>): CallListLead => ({
  id, stage: "new_lead", createdAt: ago(600), lastAttemptAt: null, lastInboundAt: null, callBackAt: null, nextTryAt: null, ...p,
});

describe("setter call list order", () => {
  it("ranks reached-out, fresh, call backs, new, due tries; counts later & booked", () => {
    const leads = [
      lead("due", { stage: "attempt_1", lastAttemptAt: ago(300), nextTryAt: ago(5) }),
      lead("new-old", { createdAt: ago(900) }),
      lead("callback", { stage: "call_back", lastAttemptAt: ago(200), callBackAt: ago(1) }),
      lead("fresh", { createdAt: ago(10) }),
      lead("inbound", { stage: "attempt_2", lastAttemptAt: ago(100), lastInboundAt: ago(20) }),
      lead("later", { stage: "attempt_1", lastAttemptAt: ago(30), nextTryAt: new Date(now.getTime() + 3_600_000) }),
      lead("booked", { stage: "appt_scheduled" }),
    ];
    const r = buildCallList(leads, now);
    expect(r.now.map((l) => l.id)).toEqual(["inbound", "fresh", "callback", "new-old", "due"]);
    expect(r.later).toBe(1);
    expect(r.booked).toBe(1);
  });

  it("buckets a fresh lead above an old never-called one", () => {
    expect(bucketOf(lead("f", { createdAt: ago(5) }), now)).toBe(2);
    expect(bucketOf(lead("o", { createdAt: ago(5000) }), now)).toBe(4);
  });

  it("explains why a lead is in the list", () => {
    expect(reasonFor(lead("x", { createdAt: ago(46080) }), now)).toMatch(/Came in 32 days ago/);
    expect(reasonFor(lead("y", { stage: "call_back", lastAttemptAt: ago(200), callBackAt: ago(1) }), now)).toMatch(/call back/i);
  });
});
