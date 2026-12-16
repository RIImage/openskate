import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { classifySession } from "./classify";
import { playByPointProgramLinks, sessionsFromBondSports, sessionsFromIcal, sessionsFromPlayByPoint } from "./index";
import { resolveYear } from "./playbypoint";
import { RINK_SOURCES } from "./sources";

// Real pages captured from each rink's public schedule on 2026-12-16 (see docs/research/rink-sources.md).
const fixture = (name: string) => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8");
const december = { from: new Date("2026-12-16T05:00:00Z"), to: new Date("2027-01-16T05:00:00Z") };
const now = new Date("2026-12-16T07:00:00Z");

describe("Cranston (Google Calendar iCal, one calendar per session type)", () => {
  it("reads Stick & Puck with Eastern times and price", () => {
    const sessions = sessionsFromIcal(fixture("cranston.ics"), december, { kind: "stick_puck" });
    expect(sessions.length).toBeGreaterThan(5);
    expect(sessions.every((s) => s.kind === "stick_puck" && s.title === "Stick & Puck")).toBe(true);
    // 10am-12pm Eastern on a weekday in December (EST, UTC-5).
    expect(sessions).toContainEqual(
      expect.objectContaining({ startsAt: "2026-12-16T15:00:00.000Z", endsAt: "2026-12-16T17:00:00.000Z", priceText: "$10" }),
    );
    expect(new Set(sessions.map((s) => s.externalKey)).size).toBe(sessions.length);
  });

  it("reads Public Skating from the second calendar", () => {
    const sessions = sessionsFromIcal(fixture("cranston-public-skating.ics"), december, { kind: "public_skate" });
    expect(sessions.length).toBeGreaterThan(5);
    expect(sessions).toContainEqual(expect.objectContaining({ startsAt: "2026-12-16T17:00:00.000Z", kind: "public_skate" }));
  });
});

describe("Meehan (Google Calendar iCal with UTC and zoned times, closures)", () => {
  const fall = { from: new Date("2026-10-01T04:00:00Z"), to: new Date("2026-12-31T05:00:00Z") };

  it("keeps recreational skates and drops closures", () => {
    const sessions = sessionsFromIcal(fixture("meehan.ics"), fall, { kind: "public_skate", title: "Recreational skate" });
    expect(sessions.length).toBeGreaterThan(5);
    expect(sessions.every((s) => s.title === "Recreational skate")).toBe(true);
    // 10:45am Eastern (EDT) on Thursday Oct 1.
    expect(sessions[0]).toMatchObject({ startsAt: "2026-10-01T14:45:00.000Z", endsAt: "2026-10-01T16:45:00.000Z" });
    const raw = fixture("meehan.ics");
    expect(raw).toMatch(/SUMMARY:Closed/);
  });

  it("has nothing in mid-December (the feed ends in November)", () => {
    expect(sessionsFromIcal(fixture("meehan.ics"), december, { kind: "public_skate" })).toEqual([]);
  });
});

describe("Westerly (PlayByPoint program page)", () => {
  it("reads session cards with the program title and no year in the date", () => {
    const sessions = sessionsFromPlayByPoint(fixture("westerly.html"), december, now);
    expect(sessions.length).toBeGreaterThan(10);
    expect(sessions[0]).toMatchObject({
      externalKey: "pbp:4963306",
      title: "Public skate",
      kind: "public_skate",
      startsAt: "2026-12-16T20:00:00.000Z",
      endsAt: "2026-12-16T22:00:00.000Z",
    });
    // January dates land in 2027.
    expect(sessions.some((s) => s.startsAt.startsWith("2027-01"))).toBe(true);
  });

  it("discovers this season's program pages from the index (absolute links)", () => {
    const links = playByPointProgramLinks(fixture("westerly-index.html"), "https://townofwesterly.playbypoint.com/programs?facility_id=1486");
    expect(links).toEqual(
      expect.arrayContaining([
        "https://townofwesterly.playbypoint.com/programs/public-skatewesterly26-27",
        "https://townofwesterly.playbypoint.com/programs/stick-time26-27",
        "https://townofwesterly.playbypoint.com/programs/pond-hockey26-27",
      ]),
    );
    // Lessons and curling are skipped before fetching; their titles also classify as not public ice.
    expect(links.some((link) => /learn-to-(skate|curl)/.test(link))).toBe(false);
    expect(classifySession("Learn to skate")).toBeNull();
    expect(classifySession("Learn to curl")).toBeNull();
  });

  it("rolls the year over from December to January", () => {
    expect(resolveYear(1, 4, 1, now)).toBe(2027); // Mon, Jan 4
    expect(resolveYear(12, 16, 3, now)).toBe(2026); // Wed, Dec 16
    expect(resolveYear(2, 30, null, now)).toBeNull();
  });
});

describe("Adelard (Bond Sports embedded JSON)", () => {
  it("keeps Public Skating slots and drops private programs", () => {
    const sessions = sessionsFromBondSports(fixture("adelard.html"), december);
    expect(sessions.length).toBeGreaterThan(5);
    expect(new Set(sessions.map((s) => s.title))).toEqual(new Set(["Public Skating"]));
    expect(sessions.every((s) => s.kind === "public_skate")).toBe(true);
    // Monday Dec 21, 12:00-2:30pm Eastern.
    expect(sessions).toContainEqual(
      expect.objectContaining({ startsAt: "2026-12-21T17:00:00.000Z", endsAt: "2026-12-21T19:30:00.000Z" }),
    );
  });

  it("throws on a page without schedule data, so the run reports an error", () => {
    expect(() => sessionsFromBondSports("<html></html>", december)).toThrow(/No Bond Sports schedule/);
  });
});

describe("RINK_SOURCES", () => {
  it("covers all 14 Rhode Island rinks once", () => {
    expect(RINK_SOURCES).toHaveLength(14);
    expect(new Set(RINK_SOURCES.map((s) => s.rinkId)).size).toBe(14);
    expect(RINK_SOURCES.filter((s) => s.feeds.length > 0).map((s) => s.slug).sort()).toEqual(["adelard", "boss", "cranston", "lynch", "meehan", "ri-sports-center", "smithfield", "westerly"]);
    for (const source of RINK_SOURCES) {
      expect(source.scheduleUrl).toMatch(/^https:\/\//);
      if (source.feeds.length === 0) expect(source.note).toBeTruthy();
    }
  });
});
