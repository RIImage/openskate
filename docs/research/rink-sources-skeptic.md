# Rink sources: independent skeptic check

Checked 2026-12-16 with fresh Firecrawl fetches (`maxAge: 0`). I did not rely on `rink-sources.md`; every quote below comes from the fetch listed with it.

| # | Rink | Verdict |
|---|---|---|
| 1 | Cranston Veterans Memorial | **CONFIRMED** |
| 2 | Washington Trust, Westerly | **CONFIRMED**, with one parser caveat (hrefs are absolute) |
| 3 | Adelard Arena | **CONFIRMED** (slot count differs from the doc; programName has a trailing space) |
| 4 | Boss Ice Arena / FinnlyConnect | **CONFIRMED** (partial: blocked by robots.txt) |
| 5 | West Warwick Civic Center | **CONFIRMED** (no machine-readable source) |

## 1. Cranston: CONFIRMED

- **Page.** https://www.cvmrink.com/public, title "Public Ice Schedule — Cranston Veteran's Memorial Ice Rink". It has one `calendar.google.com/calendar/embed` iframe. That iframe's `src=` parameters are base64. Decoded, they give 4 rink calendars plus US holidays, and one of them is `13e1f59521b50f503295cd8a2fad040c16a5f5e244033ef5874cdec3f2a90a0f@group.calendar.google.com`. So the page embeds a single combined iframe, not 4 separate ones, but the claim holds.
- **Feed.** https://calendar.google.com/calendar/ical/13e1f595…a0f%40group.calendar.google.com/public/basic.ics returned HTTP 200, `text/calendar`, with `X-WR-CALNAME:Stick & Puck`. It holds 39 VEVENTs, and every SUMMARY is "Stick & Puck". The December rule:
  ```
  DTSTART;TZID=America/New_York:20261201T100000
  DTEND;TZID=America/New_York:20261201T120000
  RRULE:FREQ=WEEKLY;WKST=SU;UNTIL=20270101T045959Z;BYDAY=FR,MO,TH,TU,WE
  EXDATE;TZID=America/New_York:20261225T100000
  ```
  It also has one-off events at 09:00–11:00 on Dec 28 and Dec 30. A parser has to expand the RRULE, apply the EXDATE, and handle extra one-off events on the same days.

## 2. Westerly (PlayByPoint): CONFIRMED

- **Program page.** https://townofwesterly.playbypoint.com/programs/public-skatewesterly26-27 has the section "# Upcoming sessions", which starts "Wed, Dec 16 / 03:00 PM - 05:00 PM / open". Sessions run through "Sun, Feb 28 12:00 PM - 05:00 PM open". The cards show no year, so the parser has to infer it across the Dec→Jan rollover.
- **Index.** https://townofwesterly.playbypoint.com/programs?facility_id=1486 returned 123,243 bytes. It links to 6 program pages. **All the hrefs are absolute; there are no relative `href="/programs/…"` links (0 matches).** Exact text from rawHtml:
  - `<a class="stretched_link text white" href="https://townofwesterly.playbypoint.com/programs/public-skatewesterly26-27">`
  - `<a class="stretched_link text white" href="https://townofwesterly.playbypoint.com/programs/stick-time26-27">`
  - `<a class="stretched_link text white" href="https://townofwesterly.playbypoint.com/programs/learn-to-skate-26-27">`

  The other three slugs are `pond-hockey26-27`, `beginner-s-pond-hockey-26-27` and `learn-to-curl-26-27`. **The slug regex must accept the absolute form.**
- **robots.txt.** https://townofwesterly.playbypoint.com/robots.txt has two `User-agent: *` groups:
  - The Cloudflare-managed group: `Allow: /` and `Content-Signal: search=yes,ai-train=no,use=reference`.
  - The site's own group: `Disallow: /reservations/*`, `/home`, `/users/`, `/magic_links`, `/mfa/`.

  `/programs/*` is not disallowed for `*`. ClaudeBot, anthropic-ai, GPTBot and other named bots are disallowed from `/`.
- **Fixture.** The index rawHtml is saved to `shared/rink-scrapers/fixtures/westerly-index.html` (123,244 bytes, not trimmed).

## 3. Adelard (Bond Sports): CONFIRMED

https://schedule.bondsports.co/schedule/Adelard-Arena-Master-Calendar returned HTTP 200 and 799,658 bytes, with 8 `self.__next_f.push` chunks. The data sits under `{"initialData":{"config":{…"slug":"Adelard-Arena-Master-Calendar"…},…"slots":[{"id":6403909,…`. Inside the chunk the JSON is escaped as `\"`.

An example slot:
- `"programId":15877`
- `"programName":"Public Skating "` (**note the trailing space: trim before matching**)
- `"sessionName":"Merry Christmas! Public Skate at Adelard Arena "`
- `startDate "2026-12-19T01:00:00.000Z"`, `"timezone":"America/New_York"`

There are 569 slots in this fetch, against 388 in the doc. The count changes over time and doesn't affect the verdict.

## 4. Boss / FinnlyConnect: CONFIRMED (partial, blocked)

https://boss.finnlyconnect.com/robots.txt returned HTTP 200 and the whole file is:
```
User-agent: *
Disallow: /
```

## 5. West Warwick: CONFIRMED (no)

https://westwarwickri.gov/?SEC=706EFDDE-B8A8-457B-8035-C96BC10019E1&Type=B_BASIC (page "Benny Magiera Ice Rink") says "**See Facebook link below for updated schedules for Stick & Puck & Public Ice Skating.**" and links to the [Civic Center Facebook Page](https://www.facebook.com/WestWarwickCivicCenterBennyMagieraIceRink). The only schedule on the page is "Ice Rink - Current open time slots August 30th - March 31st", and it is an embedded image (base64). There is no feed or structured data.
