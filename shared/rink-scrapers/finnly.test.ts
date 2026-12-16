import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { classifyFinnlyEvent, extractFinnlyEvents, isFinnlyOpenIce, parseFinnly, parseFinnlyIce } from "./finnly";

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8");
const week = { from: new Date("2026-12-16T05:00:00Z"), to: new Date("2026-12-23T05:00:00Z") };
const all = { from: new Date("2026-12-08T05:00:00Z"), to: new Date("2027-01-16T05:00:00Z") };
const count = (rows: Array<{ kind: string }>, kind: string) => rows.filter((r) => r.kind === kind).length;

describe("FinnlyConnect", () => {
  it("Boss: public skate, open hockey and open figure skating, nothing private", () => {
    const rows = parseFinnly(fixture("boss.html"), week);
    expect(count(rows, "public_skate")).toBe(6);
    expect(count(rows, "open_hockey")).toBe(3);
    expect(count(rows, "other")).toBe(3);
    expect(rows).toHaveLength(12);
    const hockey = rows.find((r) => r.kind === "open_hockey")!;
    expect(hockey).toMatchObject({ title: "Public Hockey", externalKey: expect.stringMatching(/^finnly:\d+$/) });
    // Wall clock 1:00 PM Eastern in December is 18:00 UTC.
    expect(hockey.startsAt).toMatch(/T18:00:00\.000Z$/);
    const figure = rows.find((r) => r.kind === "other")!;
    expect(figure).toMatchObject({ title: "Figure Skate (open to public)", priceText: "$10" });
  });

  it("Boss: drops a Public Skate slot booked by a named group, and keeps the rink's own description", () => {
    const rows = parseFinnly(fixture("boss.html"), { from: new Date("2026-12-08T05:00:00Z"), to: new Date("2026-12-16T05:00:00Z") });
    expect(rows.some((r) => r.startsAt === "2026-12-12T02:30:00.000Z")).toBe(false); // Housing & Residential Life, Dec 11 9:30 PM
    expect(rows.find((r) => r.startsAt === "2026-12-12T18:00:00.000Z")?.title).toBe("Public Skate & Winter Market");
    expect(rows.every((r) => !/league|learn|URI|vs/i.test(r.title))).toBe(true);
  });

  it("Smithfield: the rink's own account ('Ice Rink') counts as public", () => {
    const rows = parseFinnly(fixture("smithfield.html"), week);
    expect(count(rows, "public_skate")).toBe(3);
    expect(count(rows, "open_hockey")).toBe(2);
    expect(rows).toHaveLength(5);
  });

  it("Lynch and RI Sports Center list only rentals and leagues today, so nothing is shown", () => {
    expect(extractFinnlyEvents(fixture("lynch.html")).length).toBeGreaterThan(100);
    expect(parseFinnly(fixture("lynch.html"), all)).toEqual([]);
    expect(parseFinnly(fixture("ri-sports-center.html"), all)).toEqual([]);
  });

  it("classifies by event type and account together", () => {
    expect(classifyFinnlyEvent({ EventTypeName: "Public Skate", AccountName: "Housing & Residential Life" })).toBeNull();
    expect(classifyFinnlyEvent({ EventTypeName: "RIIL Hockey", AccountName: "Ice Rink" })).toBeNull();
    expect(classifyFinnlyEvent({ EventTypeName: "AVAILABLE ICE", AccountName: "Capitals" })).toBeNull();
    expect(classifyFinnlyEvent({ EventTypeName: "Public Skate", AccountName: "Public Skate", Closed: true })).toBeNull();
    expect(classifyFinnlyEvent({ EventTypeName: "Stick & Puck", AccountName: "Lynch Arena", FacilityName: "Lynch Arena" })).toEqual({ kind: "stick_puck", title: "Stick & Puck" });
  });

  it("finds the end of the list even when a note contains a bracket", () => {
    const html = `<script>var _onlineScheduleList = [{"EventId":1,"ScheduleNotes":"bring [skates]","EventTypeName":"Public Skate","AccountName":"Public Skate","EventStartTime":"2026-12-17T11:00:00","EventEndTime":"2026-12-17T12:50:00"}];</script>`;
    expect(parseFinnly(html, week)).toEqual([
      { externalKey: "finnly:1", kind: "public_skate", title: "Public Skate", startsAt: "2026-12-17T16:00:00.000Z", endsAt: "2026-12-17T17:50:00.000Z", priceText: null },
    ]);
  });

  it("throws on a page without schedule data, so the run reports an error", () => {
    expect(() => parseFinnly("<html></html>", week)).toThrow(/No FinnlyConnect schedule/);
  });

  it("open ice: Lynch's 'AVAILABLE ICE' blocks are a team, maintenance or holidays, so none is listed", () => {
    expect(parseFinnlyIce(fixture("lynch.html"), all)).toEqual([]);
    expect(isFinnlyOpenIce({ EventTypeName: "AVAILABLE ICE", AccountName: "Capitals" })).toBe(false);
    expect(isFinnlyOpenIce({ EventTypeName: "AVAILABLE ICE", AccountName: "ICE MAINTENANCE" })).toBe(false);
    expect(isFinnlyOpenIce({ EventTypeName: "AVAILABLE ICE", AccountName: "Ice Not Available" })).toBe(false);
  });

  it("open ice: a slot the rink marks open is listed with its time and price", () => {
    expect(isFinnlyOpenIce({ EventTypeName: "AVAILABLE ICE", AccountName: "" })).toBe(true);
    expect(isFinnlyOpenIce({ EventTypeName: "Available Ice", AccountName: "Available" })).toBe(true);
    expect(isFinnlyOpenIce({ EventTypeName: "Ice For Rent", AccountName: "Lynch Arena", FacilityName: "Lynch Arena" })).toBe(true);
    expect(isFinnlyOpenIce({ EventTypeName: "Public Skate", AccountName: "" })).toBe(false);
    const html = `<script>_onlineScheduleList = [{"EventId":77,"EventTypeName":"AVAILABLE ICE","AccountName":"Available","ScheduleNotes":"$300 per hour","EventStartTime":"2026-12-18T21:00:00","EventEndTime":"2026-12-18T22:00:00"}];</script>`;
    expect(parseFinnlyIce(html, week)).toEqual([
      { externalKey: "finnly-ice:77", startsAt: "2026-12-19T02:00:00.000Z", endsAt: "2026-12-19T03:00:00.000Z", priceText: "$300", notes: "$300 per hour" },
    ]);
    // Open ice never shows up as a public session.
    expect(parseFinnly(html, week)).toEqual([]);
  });
});
