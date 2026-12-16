import { describe, expect, it } from "vitest";
import { playByPointProgramLinks, playByPointTitle, robotsAllows, SCRAPER_USER_AGENT } from "./index";

describe("robotsAllows", () => {
  it("blocks a site that disallows everything", () => {
    expect(robotsAllows("User-agent: *\nDisallow: /", SCRAPER_USER_AGENT, "/schedule/361")).toBe(false);
  });

  it("allows when rules only block other bots or other paths", () => {
    const txt = [
      "User-agent: ClaudeBot",
      "Disallow: /",
      "",
      "User-agent: *",
      "Allow: /",
      "Disallow: /reservations/*",
      "Disallow: /users/",
    ].join("\n");
    expect(robotsAllows(txt, SCRAPER_USER_AGENT, "/programs/public-skate")).toBe(true);
    expect(robotsAllows(txt, SCRAPER_USER_AGENT, "/reservations/12")).toBe(false);
  });

  it("uses our own group over *, longest rule wins, Allow wins ties", () => {
    const txt = "User-agent: *\nDisallow: /\n\nUser-agent: OpenSkateBot\nDisallow: /private\nAllow: /private/public$";
    expect(robotsAllows(txt, SCRAPER_USER_AGENT, "/programs")).toBe(true);
    expect(robotsAllows(txt, SCRAPER_USER_AGENT, "/private/x")).toBe(false);
    expect(robotsAllows(txt, SCRAPER_USER_AGENT, "/private/public")).toBe(true);
  });

  it("treats an empty Disallow and an empty file as allow", () => {
    expect(robotsAllows("User-agent: *\nDisallow:", SCRAPER_USER_AGENT, "/x")).toBe(true);
    expect(robotsAllows("", SCRAPER_USER_AGENT, "/x")).toBe(true);
  });
});

describe("PlayByPoint discovery", () => {
  it("finds program links on the same host", () => {
    const html = `
      <a href="/programs/public-skatewesterly27-28">Public Skate</a>
      <a href="https://townofwesterly.playbypoint.com/programs/stick-time27-28/">Stick</a>
      <a href="https://other.example.com/programs/x">Other</a>
      <a href="/programs?facility_id=1486">Index</a>
      <a href="/programs/public-skatewesterly27-28">Dup</a>`;
    expect(playByPointProgramLinks(html, "https://townofwesterly.playbypoint.com/programs?facility_id=1486")).toEqual([
      "https://townofwesterly.playbypoint.com/programs/public-skatewesterly27-28",
      "https://townofwesterly.playbypoint.com/programs/stick-time27-28",
    ]);
  });

  it("reads the program title", () => {
    expect(playByPointTitle("<title> Public skate - Public Skate </title>")).toBe("Public skate");
    expect(playByPointTitle("<title>Beginner&#39;s Pond Hockey - Hockey Drop-Ins</title>")).toBe("Beginner's Pond Hockey");
  });

  it("ignores an empty User-agent line instead of treating it as ours", () => {
    const txt = "User-agent:\nDisallow: /\n\nUser-agent: *\nAllow: /";
    expect(robotsAllows(txt, SCRAPER_USER_AGENT, "/schedule")).toBe(true);
  });

  it("skips program links that are plainly not public ice", () => {
    const html = '<a href="/programs/learn-to-curl-26-27">x</a><a href="/programs/stick-time26-27">y</a><a href="/programs/learn-to-skate-26-27">z</a>';
    expect(playByPointProgramLinks(html, "https://rink.playbypoint.com/programs?facility_id=1")).toEqual(["https://rink.playbypoint.com/programs/stick-time26-27"]);
  });
});
