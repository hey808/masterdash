import { describe, expect, it } from "vitest";
import { board, median } from "./board";

const now = new Date("2026-12-08T15:00:00Z");
const ago = (min: number) => new Date(now.getTime() - min * 60_000);

describe("setter board", () => {
  it("median handles even and odd lengths", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it("counts good dials at 1:15 and leaves list imports out of time-to-first-call", () => {
    const range = { from: ago(600), to: now };
    const b = board(
      range,
      [{ id: "a", createdAt: ago(120), isListImport: false }, { id: "b", createdAt: ago(120), isListImport: true }],
      [
        { leadId: "a", setterId: "s", direction: "outbound", startedAt: ago(110), durationSeconds: 80 },
        { leadId: "b", setterId: "s", direction: "outbound", startedAt: ago(60), durationSeconds: 30 },
      ],
      [{ repId: "r", bookedById: "s", createdAt: ago(100), ranAt: ago(30), status: "ran", result: "sold" }],
    );
    expect(b.dials).toBe(2);
    expect(b.goodDials).toBe(1);
    expect(b.testsBooked).toBe(1);
    expect(b.bookedPerGoodDial).toBe(1);
    expect(b.medianSecondsToFirstCall).toBe(600); // lead a only; b is a list import
    expect(b.soldPerTestRan).toBe(1);
    expect(b.setters[0]).toMatchObject({ id: "s", dials: 2, good: 1, booked: 1 });
    expect(b.reps[0]).toMatchObject({ id: "r", scheduled: 1, ran: 1, sold: 1 });
  });
});
