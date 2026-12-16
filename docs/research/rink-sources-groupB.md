# Rink schedule sources: Group B (Rhode Island)

Researched 2026-12-16 using Firecrawl (scrape and search). All pages and feeds were fetched live (`maxAge: 0`) unless noted.
Confidence labels: **confirmed** = feed or page fetched and its contents checked; **likely** = strong indirect evidence; **uncertain** = not verified.

| Rink | Slug | Schedule URL | Platform | Scrapable | Parser strategy | Feed URL (exact, for the scraper) | robots.txt | Evidence quote | Confidence |
|---|---|---|---|---|---|---|---|---|---|
| Dennis M. Lynch Arena, Pawtucket | lynch | https://risc.finnlyconnect.com/schedule/180 (linked as "Ice Schedule" from https://lyncharena.com/) | FinnlySport / FinnlyConnect (Kendo scheduler, events embedded as JSON in the HTML) | partial: the feed is machine-readable, but it lists **no public-session event types** | finnly-embedded-json (new strategy: extract `_onlineScheduleList = [...]` from the HTML) | https://risc.finnlyconnect.com/schedule/180 | **`User-agent: * / Disallow: /`** on risc.finnlyconnect.com (lyncharena.com allows all, Crawl-delay 10). Page also sends `<meta name="robots" content="noindex, nofollow">` | Event types: `"ADULT LEAGUE"…"AVAILABLE ICE"…"ICE RENTAL","LTS","PHC PRACTICE","SKILLS"`; sample event `"EventStartTime":"2026-12-08T06:20:00",…"EventTypeName":"ICE RENTAL"` | confirmed (feed and types); likely that no public sessions are posted online |
| Portsmouth Abbey Rink, Portsmouth | portsmouth-abbey | none online. Closest pages: https://www.portsmouthabbey.org/athletic-facilities and https://www.portsmouthabbey.org/schedules-athletics (team games only) | none (school site; schedule widget covers varsity games only) | no | manual | none | portsmouthabbey.org: `disallow: /Error/` plus `Allow: /` | Patch: "open to the public for ice skating most Sunday afternoons… cost is $5"; Newport Daily News (2016): "public skating every Sunday from 2 to 4" | confirmed that no online schedule exists; likely Sun 2–4pm public skate (old sources) |
| Meehan Auditorium (Brown), Providence | meehan | https://brownrec.com/facilities/meehan-auditorium/5 | Google Calendar embed ("Meehan: University Skate") | yes (the feed is complete). Public access is uncertain, see notes | ical | https://calendar.google.com/calendar/ical/c_1mef66cpknati9d8ajeoe0e298%40group.calendar.google.com/public/basic.ics | brownrec.com: `User-agent: *` allows `/` (Crawl-delay 30). calendar.google.com: `Disallow: /` except `/` itself (the .ics is a subscription endpoint, not a crawl; flag for policy) | `"11:45am to 1:45pm, Recreation Ice Skating, Calendar: Meehan: University Skate… November 30, 2026"`; ics `X-WR-CALNAME:Meehan: University Skate` | confirmed |
| Schneider Arena (Providence College), Providence | schneider | https://app.rectimes.com/schneiderarena | RecTimes (React SPA calendar) | no: no public sessions are listed | manual (rectimes if public sessions ever appear) | none (the SPA loads data through JS; no JSON endpoint was identified) | app.rectimes.com: `User-agent: * / Disallow:` (allows all). Page sends `<meta name="robots" content="noindex">` | Week of Dec 14–20 2026: `"7:30 - 9:50am PC Women's Varsity / 11 - 3:50pm PC Men's Varsity / … Providence Capitals"`. Every slot is a team booking; nothing is "Public Skate" | confirmed that this week had none; likely none generally |
| Smithfield Municipal Ice Rink, Smithfield | smithfield | https://www.smithfieldri.gov/departments/ice-rink/ice-rink-schedule (resolves to https://smithfield.finnlyconnect.com/schedule/361) | FinnlySport / FinnlyConnect (events embedded as JSON in the HTML) | yes | finnly-embedded-json | https://smithfield.finnlyconnect.com/schedule/361 | **`User-agent: * / Disallow: /`** on smithfield.finnlyconnect.com. smithfieldri.gov allows the page (`Crawl-delay: 30`; only /scripts, /admin and *.asmx are disallowed). Page sends meta `noindex, nofollow` | `"EventStartTime":"2026-12-08T12:00:00","EventEndTime":"2026-12-08T13:20:00",…"EventTypeName":"Public Skate"` and `"2026-12-10T11:00:00"…"EventTypeName":"Public Hockey"` | confirmed |

**Policy flag:** both FinnlyConnect hosts (`risc.` and `smithfield.finnlyconnect.com`) disallow all crawling in robots.txt. The data is public and is linked from the official rink and town sites, but an automated scraper would be fetching against robots.txt. The options are: (a) fetch at most once a day with an identifying User-Agent, after asking the rink or town for permission, or (b) treat these rinks as manual. The project owner needs to decide.

## Fixtures

All fixtures are in `/home/user/openskate/shared/rink-scrapers/fixtures/`:

- `meehan.ics`: the Google Calendar basic.ics, verbatim (25,346 bytes, 75 VEVENTs, 19 RRULEs).
- `smithfield.html`: the FinnlyConnect page rawHtml. The original was 743 KB, so it is **trimmed**. All HTML is kept as returned. Only the `_onlineScheduleList` JSON array was cut, from 808 events to the 223 events that start before 2027-01-12, and it was re-serialized compactly (`separators=(',',':')`). Field names and order are unchanged.
- `lynch.html`: the FinnlyConnect page rawHtml, **trimmed** the same way (982 KB, cut from 1,114 events to 294). Use it as a negative test: it contains no public-session event types.

## Notes per rink

### Lynch Arena (lynch)
- EDGE Sports facility. The "Ice Schedule" link on the homepage goes to `https://risc.finnlyconnect.com/schedule/180`. It shares a FinnlyConnect tenant with Rhode Island Sports Center ("risc"). FacilityId is 926, `FacilityName: "Lynch Arena"`.
- **Finnly format** (the same for Smithfield):
  - The server renders a `<script>` that assigns `_eventTypeResourceList = [{"name":"EventType","field":"EventTypeId","dataSource":[{"text":…,"value":…,"color":…}]}];` and then `_onlineScheduleList = [ {...}, ... ];`, followed by `_loadDone = 1;`. Extract it by finding `_onlineScheduleList = ` and JSON-decoding from that point (Python `json.JSONDecoder().raw_decode`, or a bracket-matching scan in JS). The page has no separate XHR/JSON endpoint; all data is inline.
  - Each event has these fields: `EventId`, `FacilityId`, `FacilityName`, `EventStartTime`, `EventEndTime`, `start`, `end`, `title` (for example `"6:20 AM - 7:20 AM"`), `EventTypeId`, `EventTypeName`, `SubEventTypeName`, `AccountName`, `Description`, `ScheduleNotes`, `Maintenance{Before,After}{Start,End}Time`, `Block{Start,End}Time`, `Closed`, `ShowAccount`, `ShowEventNotes`, `ShowScheduleNotes`, `BackgroundColor`, `TextColor`.
  - Times are ISO local times with **no offset** (`"2026-12-08T06:20:00"`). Treat them as America/New_York. No timezone appears in the payload.
  - There are no recurrence rules. Every occurrence is its own event.
  - The window runs from about 1 week in the past to 6 months ahead (2026-12-08 to 2027-06-15 when fetched). The page loads that whole window regardless of the day or week view.
  - Classify events by `EventTypeName`. Ignore `Closed: true` and the pseudo-types `Conflict` (-101) and `Holiday` (-102).
- Lynch event types are ADULT LEAGUE, AVAILABLE ICE, DRYLAND, GAME, HS GAME, ICE RENTAL, LTS, PHC PRACTICE and SKILLS. None of them is public skate, stick and puck, or open hockey. The only account name matching "stick" is "BC Stickhandling Clinic", which is an ICE RENTAL. `ShowAccount` is false on all events. The homepage says "Join us for public skating", but no such sessions appear in the feed. Today the scraper would return nothing. Keep the parser wired up so it picks up any public types added later. A CatchCorner facility page also exists (https://www.catchcorner.com/facility-page/lynch-arena/home). It was not investigated and is likely rental booking only.

### Portsmouth Abbey (portsmouth-abbey)
- The school site (portsmouthabbey.org, AMAIS CMS) has no rink or public-skate schedule. The "Athletics Schedule" lists varsity and JV games only. It has an "Athletics Calendar subscription", which covers team games and is not public skating.
- Public skating is known only from third-party sources: Patch ("most Sunday afternoons… $5 per…") and a 2016 Newport Daily News article ("every Sunday from 2 to 4"). Rink phone: 401-643-1313.
- Recommendation: **manual entry**, or treat it as a recurring Sunday 2–4pm session marked "call to confirm". The research found no Facebook or Instagram schedule that could be machine-read.

### Meehan Auditorium (meehan)
- The Brown Rec facility page embeds `calendar.google.com/calendar/embed?src=c_1mef66cpknati9d8ajeoe0e298@group.calendar.google.com&ctz=America/New_York`.
- Feed URL: `https://calendar.google.com/calendar/ical/c_1mef66cpknati9d8ajeoe0e298%40group.calendar.google.com/public/basic.ics`. Fetching it confirmed it returns `X-WR-CALNAME:Meehan: University Skate`, `X-WR-TIMEZONE:America/New_York` and a VTIMEZONE block.
- Summaries seen: `Recreation Ice Skating`, `Recreation Ice Skate`, `Recreation Skate`, `Rec Skate`, `Open`, `OPEN`, `Open: Rec Skate`, `Open: Recreation Skate`. There are also **negative entries**: `Closed`, `Closed For Rec Skate At This Time`, `Closed for the Summer`, `Winter Storm Closure`. The parser must exclude summaries matching `^closed|closure` (case-insensitive).
- DTSTART comes in both forms: UTC (`DTSTART:20261111T171500Z`) and TZID-local (`DTSTART;TZID=America/New_York:20261208T113000`).
- Recurring series use `RRULE:FREQ=WEEKLY;WKST=SU;UNTIL=…;BYDAY=TH,TU` with `EXDATE;TZID=America/New_York:…`. Expand RRULEs and honour EXDATEs. Most events are single instances.
- The feed contains history back to 2022. Filter to future events. The latest DTSTART at fetch time was 2026-12-08, and the page says "No recreational skate during semester breaks and holidays", so expect gaps.
- **Public access is uncertain.** The calendar is titled "University Skate". Brown's grad guide says "A Brown student ID is required to access all campus facilities", while a Facebook answer describes them as public "University Skate" sessions. Label sessions "University Skate (check Brown ID policy)".
- Fields present: DTSTART, DTEND, DTSTAMP, UID, CREATED, LAST-MODIFIED, SEQUENCE, STATUS, SUMMARY, TRANSP. There is no LOCATION ("No location") and no DESCRIPTION.

### Schneider Arena (schneider)
- The official calendar is RecTimes at `https://app.rectimes.com/schneiderarena`, a single-venue "Ice Rink" with a week view. It is a client-rendered React app (`/static/js/main.*.js`). No JSON or ICS endpoint was found in the HTML, and the API was not reverse-engineered because there is nothing public to scrape.
- The Dec 14–20, 2026 week showed only team and rental bookings: PC varsity, Providence Capitals, RI Sting, high schools and private names. There were no public skate or stick and puck sessions. The PC club hockey page mentions "Open Skates" in Fall 2026, but those are club tryout skates for PC students.
- Verdict: no. If public sessions appear, RecTimes event titles render as `"5 - 5:50pm<br>Rhode Island Sting"`, so a rendered-HTML scrape keyed on the title text would work.

### Smithfield Municipal Ice Rink (smithfield)
- The town page `https://www.smithfieldri.gov/departments/ice-rink/ice-rink-schedule` resolves to `https://smithfield.finnlyconnect.com/schedule/361`. Firecrawl reported a final URL on the finnly host, so the town page is a redirect or wrapper. Scrape the Finnly URL directly. FacilityId is 2104, `FacilityName: "Ice Rink"`.
- Event types (`_eventTypeResourceList`): Figure Skating (8297), Private Rental (8140), **Public Free Style (8351)**, **Public Hockey (8352)**, **Public Skate (8139)**, RIIL Hockey (9023), Youth Hockey (8298), Conflict (-101) and Holiday (-102).
- Map Public Skate to public skate, Public Hockey to open hockey or pickup, and Public Free Style to a figure freestyle session that is optional for openskate. Counts in the window 2026-12-08 to 2027-06-15: 49 Public Skate and 25 Public Hockey events. No Public Free Style events were present in the fetched window.
- Public sessions have `AccountName: "Ice Rink"` and `ShowAccount: true`. A typical Public Skate runs 12:00–13:20 (`"title":"12:00 PM - 1:20 PM"`). A typical Public Hockey runs 11:00–12:20. Times are local with no offset (America/New_York), and there are no recurrence rules.
- The other Finnly format details are the same as for Lynch (see above). The town page's main content otherwise holds only images (flyers via `/home/showpublishedimage/...`) and no text schedule.
