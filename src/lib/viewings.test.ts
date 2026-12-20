import { describe, expect, test } from "vitest";
import { DEFAULT_AVAILABILITY, bookableDays, slotsForDay, toDateKey } from "./viewings";

const a = { owner_id: "o", ...DEFAULT_AVAILABILITY };
const now = new Date("2026-12-20T17:00:00Z"); // Sunday 8 pm in Kenya

describe("viewing slots use Kenyan time wherever the code runs", () => {
  test("the first slot on Tuesday is 9 am in Kenya", () => {
    expect(slotsForDay(a, "2026-12-22", [], now)[0].iso).toBe("2026-12-22T06:00:00.000Z");
  });
  test("a moment after midnight in Kenya belongs to the new day", () => {
    expect(toDateKey(new Date("2026-12-21T21:30:00Z"))).toBe("2026-12-22");
  });
  test("a booked slot cannot be taken again; Sundays and Christmas are closed", () => {
    const s = slotsForDay(a, "2026-12-22", ["2026-12-22T06:00:00+00:00"], now);
    expect([s[0].available, s[1].available]).toEqual([false, true]);
    const keys = bookableDays(a, [], now).map((d) => d.key);
    expect(keys).not.toContain("2026-12-25");
    expect(keys).not.toContain("2026-12-27");
    expect(keys[0]).toBe("2026-12-21");
  });
});
