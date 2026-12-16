# Rink schedule sources: Group A (Rhode Island)

Researched 2026-12-16 with Firecrawl (scrape and search). Bash and curl cannot reach rink sites from this container. Each claim is marked **confirmed** (I fetched it and checked it), **likely**, or **uncertain**.

| Rink | Slug | Schedule URL | Platform | Scrapable | Parser strategy | Feed URL (exact, for the scraper) | robots.txt | Evidence quote | Confidence |
|---|---|---|---|---|---|---|---|---|---|
| Cranston Veterans Memorial Rink | `cranston` | https://www.cvmrink.com/public | Squarespace page with an embedded Google Calendar (5 calendars, 4 of them rink calendars) | **yes** | `ical` | Stick & Puck: `https://calendar.google.com/calendar/ical/13e1f59521b50f503295cd8a2fad040c16a5f5e244033ef5874cdec3f2a90a0f%40group.calendar.google.com/public/basic.ics` (Public Skating, Adult Skate and Rock'n Skate feeds are listed in the notes) | cvmrink.com: `/public` is allowed. Squarespace disallows `/*?format=json` and `/*?format=ical`, which we don't need. calendar.google.com is a separate host. | `10am to 12pm, Stick & Puck, Calendar: Stick & Puck, Location: Cranston Veterans Memorial Ice, 900 Phenix Ave, Cranston, RI 02921, USA, December 15, 2026` | confirmed (all 4 .ics feeds fetched: HTTP 200, `text/calendar`) |
| June Rockwell Levy Rink | `levy` | No official schedule page. Only https://m.facebook.com/pages/Levy-Ice-Rink/131247790271741 and phone 401-568-8615 | Facebook only. Occasional league "open skate" events appear on the BJHL SportsEngine site (bjhl.org) | **no** | `manual` | none (each BJHL event has its own iCal file, e.g. `https://www.bjhl.org/single_event/ical_feed?event_id=567595728`, but there is no rink-wide feed) | n/a (no rink site) | Third-party listing: "Currently, the Levy Rink is open for public skating on Sundays, from 11AM to 11:50AM. Please check for any schedule updates by calling the rink" | confirmed that there is no official site or feed. Sunday-hours claim is uncertain (third-party) |
| Boss Ice Arena (URI) | `boss` | https://boss.finnlyconnect.com/schedule/376 (linked from bossicearena.com as "CLICK HERE TO VIEW CALENDAR!"). The Wix program pages have no times. | FinnlyConnect (Kendo scheduler). All events are server-rendered as JSON in an inline `<script>` (`_onlineScheduleList = [...]`) | **yes** (with a robots caveat) | `finnly-json` (html page + embedded JSON) | `https://boss.finnlyconnect.com/schedule/376` | **boss.finnlyconnect.com/robots.txt: `User-agent: *` / `Disallow: /`**, and the page sets `<meta name="robots" content="noindex, nofollow">`. bossicearena.com (Wix) allows everything. | `"EventStartTime":"2026-12-15T13:00:00","EventEndTime":"2026-12-15T14:20:00",...,"AccountName":"Open Hockey",...,"EventTypeName":"Public Hockey"` | confirmed |
| Cabot Memorial Rink (St. George's School) | `cabot` | https://www.hilltopsports.org/ (Hilltop Sports LLC runs the public skates). Also posted at https://www.facebook.com/hilltopsportsLLC/ | Square Online page with a JPG flyer (image only) | **no** | `manual` | none (flyer image: `https://34b1c267fda6e38e1fed.cdn6.editmysite.com/uploads/b/34b1c267fda6e38e1fed4ad010d291173063f6b343f4f3e5090a6de81b8047c7/Public%20Skate%20Flyer%202026_1794934034.jpg`) | hilltopsports.org: `/` is allowed, `Crawl-delay: 5` | From the flyer (OCR): "Public Skate of 2026-2027 / Saturday November 28th 7:30-9:30pm / Saturday December 19th 7:00-9:00pm / Saturday January 2nd 7:30-9:30pm / Saturday January 9th 7:30-9:30pm" | confirmed |
| Rhode Island Sports Center | `ri-sports-center` | https://risc.finnlyconnect.com/schedule/179 (the "Ice Schedule" link on risportscenter.com) | FinnlyConnect (same embedded `_onlineScheduleList` JSON as Boss) | **partial**: the feed parses, but no public sessions are listed | `finnly-json` | `https://risc.finnlyconnect.com/schedule/179` | **risc.finnlyconnect.com/robots.txt: `Disallow: /`** plus a noindex/nofollow meta tag. risportscenter.com allows everything, `Crawl-delay: 10`. | None of the 1,356 events (2026-12-08 to 2027-06-15) is a public session. The event types are only `ICE RENTAL, PHC PRACTICE, GAME, ADULT LEAGUE, AVAILABLE ICE, SKILLS, LTS, HS GAME`. risportscenter.com/programs-1/public-skate/ and /stick-puck/ say "Dates and Times Coming Soon!" | confirmed |

## Fixtures

Saved in `/home/user/openskate/shared/rink-scrapers/fixtures/`:

- `cranston.ics`: the Stick & Puck Google Calendar feed, byte-exact (CRLF line endings kept). 35 KB, 39 VEVENTs.
- `cranston-public-skating.ics`: the Public Skating feed, byte-exact. 50 KB, 58 VEVENTs. This is an extra file so the parser can be tested against a second calendar.
- `boss.html`: the FinnlyConnect rawHtml, **trimmed**. The original was 435 KB. The HTML is unchanged except the `_onlineScheduleList` array: it now keeps every Public Skate / Public Hockey / Figure Skate event (2026-12-08 to 2027-01-15) plus all other events that start before 2026-12-16. That is 162 of the 405 events. The array was re-serialized as compact JSON and is still valid. 229 KB.
- `ri-sports-center.html`: the FinnlyConnect rawHtml, **trimmed**. The original was 1.18 MB. The HTML is unchanged except `_onlineScheduleList`, which keeps the 78 of 1,356 events that start before 2026-12-15. 150 KB. Use it as a negative test: a public-session filter should return 0 events.
- No fixtures for `levy` or `cabot`, because their verdict is "no".

## Notes per rink

### Cranston Veterans Memorial Rink (`cranston`): ical, confirmed

- The page is Squarespace. The schedule is a Google Calendar iframe: `calendar.google.com/calendar/embed?...&ctz=America%2FNew_York&title=CVM%20Public%20Ice%20Schedule&src=...`. Each `src=` value is a base64-encoded calendar ID. Decoded, they are:
  - **Stick & Puck**: `13e1f59521b50f503295cd8a2fad040c16a5f5e244033ef5874cdec3f2a90a0f@group.calendar.google.com`
  - **Public Skating**: `a2f5d1296a00a288bae699cf743e11f902fcba21604427a2d38421ed059720c2@group.calendar.google.com`
  - **Adult Skate**: `23693dd81aaf7826cbd378dc2abe175bdc20485bdcffa16b992261f10dc8efde@group.calendar.google.com`
  - **Rock'n Skate**: `8f6fc3a6b1030569b801add9c6a18b34b5fd197074b977dbda567b170ce2077b@group.calendar.google.com`
  - `en.usa#holiday@group.v.calendar.google.com`: US holidays. Ignore it.
- Feed URL pattern: `https://calendar.google.com/calendar/ical/<id with @ encoded as %40>/public/basic.ics`. I fetched all four and confirmed each one by its `X-WR-CALNAME`.
- Each calendar holds one session type. `SUMMARY` always equals the calendar name: `Stick & Puck`, `Public Skating`, `Adult Skate`, `Rock'n Skate` (note the ASCII apostrophe in `Rock'n`). Map the session type per feed rather than parsing titles.
- Timezone: `X-WR-TIMEZONE:America/New_York`, with a full VTIMEZONE block. Most events use `DTSTART;TZID=America/New_York:20261215T100000`. **Some are in UTC instead**, e.g. `DTSTART:20260729T143000Z`, so handle both forms.
- Recurrence is used heavily. You must expand `RRULE` (e.g. `RRULE:FREQ=WEEKLY;WKST=SU;UNTIL=20270101T045959Z;BYDAY=FR,MO,TH,TU,WE` and `FREQ=DAILY;...`) and apply `EXDATE;TZID=...` (e.g. a Christmas exclusion, `EXDATE;TZID=America/New_York:20261225T100000`). Moved or edited single occurrences show up as separate VEVENTs that share the `UID` and carry a `RECURRENCE-ID;TZID=...`. Those must override the matching expanded instance. Use a library such as `node-ical` with rrule support, or `ical.js`.
- Fields present: DTSTART, DTEND, RRULE, EXDATE, RECURRENCE-ID, UID, SUMMARY, DESCRIPTION (HTML with price and rules, e.g. "$10 Admission"), LOCATION ("Cranston Veterans Memorial Ice\, 900 Phenix Ave\, Cranston\, RI 02921\, USA"), STATUS:CONFIRMED, CLASS:PUBLIC, LAST-MODIFIED, SEQUENCE.
- The feeds include past events back to mid-2026. Filter to now or later after expanding.
- Typical sessions in the HTML-rendered agenda: weekdays have Stick & Puck 10am to 12pm and Public Skating 12pm to 2pm, and Rock'n Skate runs on Saturday nights.
- Squarespace robots.txt disallows `?format=json` and `?format=ical`. We don't use either: the Google `.ics` is the source.

### June Rockwell Levy Rink (`levy`): manual, confirmed that no feed exists

- The rink is town-owned (Burrillville), but burrillville.org only mentions it in budget documents. There is no schedule page there.
- Online presence is a Facebook page plus third-party listings. Kids Out and About says "open for public skating on Sundays, from 11AM to 11:50AM". This is uncertain, may be stale, and I did not verify it.
- The Burrillville Junior Hockey League's SportsEngine site (bjhl.org) posts occasional one-off "BJHL OPEN SKATE" or "Skate with Santa" events at Levy, each with its own iCal. These are league fundraisers, not regular rink sessions. The site calendar loads through JavaScript, and I found no rink-wide feed (the `event_rss_feed?tags=` link has an empty tag).
- Recommendation: enter Levy manually, or show only a "call the rink" entry.

### Boss Ice Arena (`boss`): finnly-json, confirmed (robots caveat)

- bossicearena.com is a Wix site. `/public-skating-programs` and `/public-hockey-prorgrams` (that misspelling is the real URL) give only prices and descriptions, with no times. The home page links to FinnlyConnect: `https://boss.finnlyconnect.com/schedule/376` (SiteId 163, FacilityId 2141 "Boss Ice Arena", ScheduleHeaderId 376).
- **No XHR or JSON API.** The page JS (`/js/Pages/Schedule/*.js`) reads only global variables that the server writes into an inline script: `_facilityList`, `_eventTypeList`, `_eventTypeResourceList`, `_selectedEventTypeList`, `_onlineScheduleList`. Changing the date in the UI only re-renders that same array. One GET returns about 5 to 6 weeks of data: a week back plus about 5 weeks ahead (2026-12-08 to 2027-01-15 on 2026-12-16).
- To extract: find `_onlineScheduleList = ` in the HTML and JSON-parse from there with a raw/streaming decoder, since the array ends with `];`.
- Event fields: `EventId, FacilityId, FacilityName, EventStartTime, EventEndTime` (local naive ISO with no offset, e.g. `2026-12-15T11:00:00`; treat as America/New_York), `EventTypeId, EventTypeName, AccountName, Description, ScheduleNotes, start, end, title` ("11:00 AM - 12:50 PM"), `Closed, BlockStart/EndTime, MaintenanceAfter*`, colors.
- Public session types (EventTypeName → EventTypeId):
  - `Public Skate` (8375): AccountName is usually `Public Skate`, and Description is sometimes set, e.g. "Public Skate & Winter Market".
  - `Public Hockey` (8388): AccountName is `Open Hockey`.
  - `Figure Skate` (8444): AccountName is `Figure Skate- Open to Public! $10`.
- **Caveat:** EventTypeName `Public Skate` once had AccountName `Housing & Residential Life` (2026-12-11 9:30 PM). That looks like a private URI booking. Filter on EventTypeName **and** `AccountName in {"Public Skate","Open Hockey"}` (or an AccountName that contains "Open to Public").
- The website says Stick & Puck is offered only in spring and summer and some school vacations. No Stick & Puck event type exists in the current data.
- Pattern seen: Mon/Tue/Wed/Fri have Figure Skate 8:30 to 10:20, Public Skate 11:00 to 12:50 and Open Hockey 13:00 to 14:20. Sat/Sun have Public Skate 13:00 to 14:50.
- **robots.txt on `*.finnlyconnect.com` is `Disallow: /` for all agents**, plus `noindex, nofollow`. The data is machine-readable, but automated fetching is against the stated crawler policy. Before production scraping, get permission from the rink or Finnly, or fetch at most once a day with an honest UA and treat it as a policy decision.

### Cabot Memorial Rink / St. George's (`cabot`): manual, confirmed

- Public skates at St. George's rink (375 Purgatory Rd, Middletown) are run by Hilltop Sports LLC. The only schedule is a flyer image on hilltopsports.org, a Square Online / editmysite site, plus Facebook posts. The page HTML has no session text.
- Flyer text for 2026-2027 has 4 Saturday sessions: Nov 28 7:30 to 9:30pm, Dec 19 7:00 to 9:00pm, Jan 2 7:30 to 9:30pm, Jan 9 7:30 to 9:30pm. Price is $10 for 2 hours.
- There are only a handful of dates per season, so enter them manually. An image-hash watch on the flyer URL could flag changes.
- stgeorges.edu has an old (2017) "Rink Schedule" calendar popup (`pagecalpop.cfm`). It is not current and not public-facing for these sessions (uncertain).

### Rhode Island Sports Center (`ri-sports-center`): finnly-json, partial (no public sessions), confirmed

- risportscenter.com is a WordPress site run by EDGE Sports Group (which also runs Lynch Arena). Its "Ice Schedule" button goes to `https://risc.finnlyconnect.com/schedule/179` (FacilityId 942 "RI Sports Center").
- It uses the same FinnlyConnect format as Boss, so the same parser works. This page embeds a much longer window: 1,356 events, 2026-12-08 to 2027-06-15, about 1.2 MB.
- No public session types exist (`_eventTypeList`: ADULT LEAGUE, AVAILABLE ICE, DRYLAND, GAME, HS GAME, ICE RENTAL, LTS, PHC PRACTICE, SKILLS). The `/programs-1/public-skate/` and `/programs-1/stick-puck/` pages are template copies ("canton ice house public skate … Dates and Times Coming Soon!").
- Recommendation: run the Finnly parser with a type filter of {Public Skate, Stick & Puck, Open Hockey, Freestyle}-like names, and expect 0 results for now. Re-check periodically.
- The same robots caveat as Boss applies: `risc.finnlyconnect.com/robots.txt` is `Disallow: /`.
