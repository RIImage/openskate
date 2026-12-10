import { describe, expect, it } from "vitest";
import { toE164 } from "./phone";
import { addEasternDays, formatWhen, formatWhenCard, nextWeekdayAt, weekKey, zonedToUtc } from "./time";

describe("zonedToUtc", () => {
  it("converts a winter Eastern evening to UTC", () => {
    const date = zonedToUtc(2026, 1, 15, 20, 0);
    expect(date.toISOString()).toBe("2026-01-16T01:00:00.000Z");
  });

  it("picks a future weekday", () => {
    const now = new Date("2026-10-27T12:00:00.000Z");
    const iso = nextWeekdayAt(4, 20, 0, now);
    const formatted = formatWhen(iso);
    expect(formatted.startsWith("Thursday")).toBe(true);
    expect(new Date(iso).getTime()).toBeGreaterThan(now.getTime());
  });

  it("builds a Monday week key in Eastern time", () => {
    expect(weekKey(new Date("2026-10-27T16:00:00.000Z"))).toBe("2026-10-26");
  });

  it("keeps the same Eastern clock time one week later", () => {
    expect(addEasternDays("2026-01-16T01:00:00.000Z", 7)).toBe("2026-01-23T01:00:00.000Z");
    expect(formatWhen(addEasternDays("2026-01-16T01:00:00.000Z", 7))).toContain("8:00 PM");
  });

  it("labels a short on-screen time as Eastern", () => {
    expect(formatWhenCard("2026-01-16T01:00:00.000Z")).toBe("Thu, Jan 15, 8:00 PM ET");
    expect(formatWhen("2026-01-16T01:00:00.000Z")).toContain("ET");
  });
});

describe("toE164", () => {
  it("normalizes US numbers and rejects junk", () => {
    expect(toE164("(401) 555-0134")).toBe("+14015550134");
    expect(toE164("+1 401 555 0134")).toBe("+14015550134");
    expect(toE164("4015550134")).toBe("+14015550134");
    expect(toE164("123")).toBeNull();
    expect(toE164("")).toBeNull();
  });
});
