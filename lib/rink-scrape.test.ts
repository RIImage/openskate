import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import type { Repo, ScrapeRunInput } from "@/lib/repo-types";
import { runRinkScrape } from "@/lib/rink-scrape";
import type { RinkSource } from "@/shared/types";

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, "../shared/rink-scrapers/fixtures", name), "utf8");
const now = new Date("2026-12-16T07:00:00.000Z");

function fakeRepo(sources: RinkSource[] = []) {
  const runs: ScrapeRunInput[] = [];
  const repo = {
    async listRinkSources() {
      return sources;
    },
    async saveScrapeRun(input: ScrapeRunInput) {
      runs.push(input);
      return { upserted: input.sessions?.length ?? 0, removed: 0 };
    },
  } as unknown as Repo;
  return { repo, runs };
}

type Route = { status: number; body: string; location?: string } | Error;

function fakeFetch(routes: Record<string, Route>) {
  const seen: Array<{ url: string; agent: string | null }> = [];
  const fetcher = async (url: string, init: RequestInit) => {
    seen.push({ url, agent: new Headers(init.headers).get("user-agent") });
    const route = routes[url] ?? { status: 404, body: "" };
    if (route instanceof Error) throw route;
    if (route.location) return new Response(null, { status: route.status, headers: { location: route.location } });
    return new Response(route.body, { status: route.status });
  };
  return { fetcher, seen };
}

const cal = (id: string) => `https://calendar.google.com/calendar/ical/${encodeURIComponent(id)}/public/basic.ics`;
const ok = (body: string) => ({ status: 200, body });

describe("runRinkScrape", () => {
  it("reads each enabled rink, honors robots.txt, and isolates failures", async () => {
    const { repo, runs } = fakeRepo([
      { rinkId: "77777777-7777-4777-8777-777777777777", enabled: false, lastRunAt: null, lastStatus: null, lastError: null, lastCount: null },
    ]);
    const { fetcher, seen } = fakeFetch({
      // Cranston: Stick & Puck feed works, the other three calendars are empty.
      [cal("13e1f59521b50f503295cd8a2fad040c16a5f5e244033ef5874cdec3f2a90a0f@group.calendar.google.com")]: ok(fixture("cranston.ics")),
      [cal("a2f5d1296a00a288bae699cf743e11f902fcba21604427a2d38421ed059720c2@group.calendar.google.com")]: ok(fixture("cranston-public-skating.ics")),
      [cal("23693dd81aaf7826cbd378dc2abe175bdc20485bdcffa16b992261f10dc8efde@group.calendar.google.com")]: ok("BEGIN:VCALENDAR\nEND:VCALENDAR"),
      [cal("8f6fc3a6b1030569b801add9c6a18b34b5fd197074b977dbda567b170ce2077b@group.calendar.google.com")]: ok("BEGIN:VCALENDAR\nEND:VCALENDAR"),
      // Westerly: robots allows /programs, index lists the programs.
      "https://townofwesterly.playbypoint.com/robots.txt": ok("User-agent: ClaudeBot\nDisallow: /\n\nUser-agent: *\nAllow: /\nDisallow: /users/"),
      "https://townofwesterly.playbypoint.com/programs?facility_id=1486": ok(fixture("westerly-index.html")),
      "https://townofwesterly.playbypoint.com/programs/public-skatewesterly26-27": ok(fixture("westerly.html")),
      "https://townofwesterly.playbypoint.com/programs/stick-time26-27": ok("<title>Stick time - Hockey Drop-Ins</title>"),
      "https://townofwesterly.playbypoint.com/programs/pond-hockey26-27": ok("<title>Pond Hockey - Hockey Drop-Ins</title>"),
      "https://townofwesterly.playbypoint.com/programs/beginner-s-pond-hockey-26-27": ok("<title>Beginner's Pond Hockey</title>"),
      "https://townofwesterly.playbypoint.com/programs/learn-to-skate-26-27": ok("<title>Learn to skate - Clinic</title>"),
      "https://townofwesterly.playbypoint.com/programs/learn-to-curl-26-27": ok("<title>Learn to curl - Curling</title>"),
      // Adelard: robots.txt is 404 (allowed), but the page fetch fails.
      "https://schedule.bondsports.co/schedule/Adelard-Arena-Master-Calendar": new Error("socket hang up"),
    });
    const results = await runRinkScrape(repo, { now, fetcher });
    const bySlug = Object.fromEntries(results.map((r) => [r.slug, r]));

    expect(bySlug.cranston).toMatchObject({ status: "ok", error: null });
    expect(bySlug.cranston.count).toBeGreaterThan(10);
    expect(bySlug.westerly.status).toBe("ok");
    expect(bySlug.westerly.count).toBeGreaterThan(10);
    expect(bySlug.adelard).toMatchObject({ status: "error", error: "socket hang up" });
    expect(bySlug.meehan).toMatchObject({ status: "skipped" });

    // A failed rink keeps its old rows: no session list is sent.
    expect(runs.find((r) => r.rinkId === "6750728a-43df-46f4-8bc5-51a8874387c2")).toMatchObject({ status: "error", sessions: null });
    // Google Calendar subscription feeds are read without a robots check; other hosts are checked first.
    expect(seen.some((s) => s.url === "https://calendar.google.com/robots.txt")).toBe(false);
    expect(seen.findIndex((s) => s.url.endsWith("playbypoint.com/robots.txt"))).toBeLessThan(
      seen.findIndex((s) => s.url.includes("/programs?facility_id")),
    );
    expect(seen.every((s) => s.agent?.startsWith("OpenSkateBot"))).toBe(true);
    // Programs that are plainly not public ice are never fetched.
    expect(seen.some((s) => /learn-to-(skate|curl)/.test(s.url))).toBe(false);
    // Sessions are stored with the schedule page skaters should check.
    expect(runs.find((r) => r.rinkId === "33333333-3333-4333-8333-333333333333")?.sourceUrl).toBe("https://www.cvmrink.com/public");
  });

  it("marks a rink blocked when robots.txt disallows us", async () => {
    const { repo, runs } = fakeRepo();
    const { fetcher, seen } = fakeFetch({
      "https://schedule.bondsports.co/robots.txt": ok("User-agent: *\nDisallow: /"),
    });
    const results = await runRinkScrape(repo, { now, fetcher, rinkIds: ["6750728a-43df-46f4-8bc5-51a8874387c2"] });
    expect(results).toEqual([expect.objectContaining({ slug: "adelard", status: "blocked" })]);
    expect(runs[0]).toMatchObject({ status: "blocked", sessions: null });
    expect(seen.map((s) => s.url)).toEqual(["https://schedule.bondsports.co/robots.txt"]);
  });

  it("falls back to known program pages when the PlayByPoint index can't be read", async () => {
    const { repo } = fakeRepo();
    const { fetcher, seen } = fakeFetch({
      "https://townofwesterly.playbypoint.com/programs?facility_id=1486": { status: 500, body: "" },
      "https://townofwesterly.playbypoint.com/programs/public-skatewesterly26-27": ok(fixture("westerly.html")),
      "https://townofwesterly.playbypoint.com/programs/stick-time26-27": ok("<title>Stick time - Hockey</title>"),
      "https://townofwesterly.playbypoint.com/programs/pond-hockey26-27": ok("<title>Pond Hockey</title>"),
      "https://townofwesterly.playbypoint.com/programs/beginner-s-pond-hockey-26-27": ok("<title>Beginner's Pond Hockey</title>"),
    });
    const [result] = await runRinkScrape(repo, { now, fetcher, rinkIds: ["d02a814c-65c5-4d47-8fc4-fadfcfc88c2f"] });
    expect(result.status).toBe("ok");
    expect(result.count).toBeGreaterThan(10);
    expect(seen.some((s) => s.url.endsWith("stick-time26-27"))).toBe(true);
  });

  it("keeps the old rows when a feed that had sessions suddenly comes back empty", async () => {
    const westerly = "d02a814c-65c5-4d47-8fc4-fadfcfc88c2f";
    const { repo, runs } = fakeRepo([{ rinkId: westerly, enabled: true, lastRunAt: null, lastStatus: "ok", lastError: null, lastCount: 30 }]);
    const empty = ok("<title>Public skate - Westerly</title><p>Markup changed</p>");
    const { fetcher } = fakeFetch({
      "https://townofwesterly.playbypoint.com/programs?facility_id=1486": { status: 500, body: "" },
      "https://townofwesterly.playbypoint.com/programs/public-skatewesterly26-27": empty,
      "https://townofwesterly.playbypoint.com/programs/stick-time26-27": empty,
      "https://townofwesterly.playbypoint.com/programs/pond-hockey26-27": empty,
      "https://townofwesterly.playbypoint.com/programs/beginner-s-pond-hockey-26-27": empty,
    });
    const [result] = await runRinkScrape(repo, { now, fetcher, rinkIds: [westerly] });
    expect(result.status).toBe("error");
    expect(result.error).toMatch(/came back empty/);
    expect(runs[0]).toMatchObject({ status: "error", sessions: null });
  });

  it("checks robots.txt again when a page redirects to another host", async () => {
    const { repo, runs } = fakeRepo();
    const { fetcher, seen } = fakeFetch({
      "https://schedule.bondsports.co/schedule/Adelard-Arena-Master-Calendar": { status: 302, body: "", location: "https://elsewhere.example/schedule" },
      "https://elsewhere.example/robots.txt": ok("User-agent: *\nDisallow: /schedule"),
    });
    const [result] = await runRinkScrape(repo, { now, fetcher, rinkIds: ["6750728a-43df-46f4-8bc5-51a8874387c2"] });
    expect(result.status).toBe("blocked");
    expect(runs[0].sessions).toBeNull();
    expect(seen.some((s) => s.url === "https://elsewhere.example/schedule")).toBe(false);
  });

  it("reads a FinnlyConnect page the rink permitted, without asking robots.txt, and stores public sessions only", async () => {
    const boss = "66666666-6666-4666-8666-666666666666";
    const { repo, runs } = fakeRepo();
    const { fetcher, seen } = fakeFetch({
      "https://boss.finnlyconnect.com/robots.txt": ok("User-agent: *\nDisallow: /"),
      "https://boss.finnlyconnect.com/schedule/376": ok(fixture("boss.html")),
    });
    const [result] = await runRinkScrape(repo, { now, fetcher, rinkIds: [boss] });
    expect(result).toMatchObject({ slug: "boss", status: "ok" });
    expect(result.count).toBeGreaterThan(20);
    expect(seen.map((s) => s.url)).toEqual(["https://boss.finnlyconnect.com/schedule/376"]);
    expect(runs[0].sessions?.every((row) => ["public_skate", "open_hockey", "other"].includes(row.kind))).toBe(true);
    // Finnly feeds also report open rentable ice; Boss lists none, so it's an empty list (not null).
    expect(runs[0].iceSlots).toEqual([]);
  });

  it("still honors robots.txt when a permitted Finnly page redirects somewhere else", async () => {
    const boss = "66666666-6666-4666-8666-666666666666";
    const { repo } = fakeRepo();
    const { fetcher } = fakeFetch({
      "https://boss.finnlyconnect.com/robots.txt": ok("User-agent: *\nDisallow: /"),
      "https://boss.finnlyconnect.com/schedule/376": { status: 302, body: "", location: "/schedule/999" },
    });
    const [result] = await runRinkScrape(repo, { now, fetcher, rinkIds: [boss] });
    expect(result.status).toBe("blocked");
  });
});
