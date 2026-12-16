import { describe, expect, it } from "vitest";
import { parseIcal } from "./ical";

const window = { from: new Date("2026-10-26T04:00:00Z"), to: new Date("2026-11-16T05:00:00Z") };

function cal(...events: string[]): string {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "X-WR-TIMEZONE:America/New_York", ...events, "END:VCALENDAR"].join("\r\n");
}

describe("parseIcal", () => {
  it("reads a single zoned event", () => {
    const out = parseIcal(
      cal(
        "BEGIN:VEVENT",
        "UID:one@test",
        "DTSTART;TZID=America/New_York:20261028T100000",
        "DTEND;TZID=America/New_York:20261028T120000",
        "SUMMARY:Stick & Puck",
        "DESCRIPTION:$15 per skater",
        "END:VEVENT",
      ),
      window,
    );
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      title: "Stick & Puck",
      startsAt: "2026-10-28T14:00:00.000Z",
      endsAt: "2026-10-28T16:00:00.000Z",
      priceText: "$15 per skater",
    });
  });

  it("keeps the wall-clock time of a weekly rule across the end of daylight saving", () => {
    const out = parseIcal(
      cal(
        "BEGIN:VEVENT",
        "UID:weekly@test",
        "DTSTART;TZID=America/New_York:20261019T120000",
        "DTEND;TZID=America/New_York:20261019T133000",
        "RRULE:FREQ=WEEKLY;BYDAY=MO",
        "SUMMARY:Noon Hockey",
        "END:VEVENT",
      ),
      window,
    );
    // Oct 26 is EDT (UTC-4); Nov 2 and Nov 9 are EST (UTC-5). Noon local each time.
    expect(out.map((s) => s.startsAt)).toEqual([
      "2026-10-26T16:00:00.000Z",
      "2026-11-02T17:00:00.000Z",
      "2026-11-09T17:00:00.000Z",
    ]);
    expect(out[1].endsAt).toBe("2026-11-02T18:30:00.000Z");
  });

  it("applies EXDATE, RECURRENCE-ID overrides and cancelled instances", () => {
    const out = parseIcal(
      cal(
        "BEGIN:VEVENT",
        "UID:rec@test",
        "DTSTART;TZID=America/New_York:20261027T180000",
        "DURATION:PT1H",
        "RRULE:FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20261106T040000Z",
        "EXDATE;TZID=America/New_York:20261029T180000",
        "SUMMARY:Public Skate",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:rec@test",
        "RECURRENCE-ID;TZID=America/New_York:20261103T180000",
        "DTSTART;TZID=America/New_York:20261103T190000",
        "DTEND;TZID=America/New_York:20261103T200000",
        "SUMMARY:Public Skate (late)",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:rec@test",
        "RECURRENCE-ID;TZID=America/New_York:20261105T180000",
        "DTSTART;TZID=America/New_York:20261105T180000",
        "STATUS:CANCELLED",
        "SUMMARY:Public Skate",
        "END:VEVENT",
      ),
      window,
    );
    expect(out.map((s) => [s.title, s.startsAt])).toEqual([
      ["Public Skate", "2026-10-27T22:00:00.000Z"],
      ["Public Skate (late)", "2026-11-04T00:00:00.000Z"],
    ]);
    // The moved instance keeps the key of the slot it replaced, so reruns update it in place.
    expect(out[1].externalKey).toBe("rec@test@2026-11-03T23:00:00.000Z");
  });

  it("limits a DAILY rule to its BYDAY days", () => {
    const out = parseIcal(
      cal(
        "BEGIN:VEVENT",
        "UID:weekdays@test",
        "DTSTART;TZID=America/New_York:20261026T100000",
        "DTEND;TZID=America/New_York:20261026T120000",
        "RRULE:FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR;COUNT=6",
        "SUMMARY:Stick & Puck",
        "END:VEVENT",
      ),
      window,
    );
    // Mon Oct 26 through Fri Oct 30, skip the weekend, then Mon Nov 2.
    expect(out.map((s) => s.startsAt.slice(0, 10))).toEqual(["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30", "2026-11-02"]);
  });

  it("honors COUNT and INTERVAL", () => {
    const out = parseIcal(
      cal(
        "BEGIN:VEVENT",
        "UID:count@test",
        "DTSTART:20261026T230000Z",
        "DTEND:20261027T000000Z",
        "RRULE:FREQ=DAILY;INTERVAL=2;COUNT=3",
        "SUMMARY:Open Hockey",
        "END:VEVENT",
      ),
      window,
    );
    expect(out.map((s) => s.startsAt)).toEqual([
      "2026-10-26T23:00:00.000Z",
      "2026-10-28T23:00:00.000Z",
      "2026-10-30T23:00:00.000Z",
    ]);
  });

  it("unfolds long lines, unescapes text, skips all-day and out-of-window events", () => {
    const out = parseIcal(
      cal(
        "BEGIN:VEVENT",
        "UID:fold@test",
        "DTSTART;TZID=America/New_York:20261101T130000",
        "DTEND;TZID=America/New_York:20261101T143000",
        "SUMMARY:Adult Stick \\, Puck and ",
        " Open Hockey",
        "BEGIN:VALARM",
        "SUMMARY:Ignore me",
        "END:VALARM",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:allday@test",
        "DTSTART;VALUE=DATE:20261101",
        "SUMMARY:Rink closed",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:old@test",
        "DTSTART;TZID=America/New_York:20261001T130000",
        "SUMMARY:Public Skate",
        "END:VEVENT",
      ),
      window,
    );
    expect(out).toHaveLength(1);
    expect(out[0].title).toBe("Adult Stick , Puck and Open Hockey");
  });
});
