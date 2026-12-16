# Rink schedule sources: Group C (Warwick / West Warwick / Westerly / Woonsocket)

Researched 2026-12-16 with Firecrawl (search + scrape, `maxAge: 0`). "Confirmed" means a live fetch returned the data described.

| Rink | Slug | Schedule URL | Platform | Scrapable | Parser strategy | Feed URL (exact, for the scraper) | robots.txt | Evidence quote | Confidence |
|---|---|---|---|---|---|---|---|---|---|
| Thayer Arena (Warwick) | thayer | https://www.warwickri.gov/359/Thayer-Warburton-Ice-Arenas | CivicPlus/CivicEngage page linking to **PDF** flyers in the DocumentCenter | partial | manual (or html-list to find the PDF links, then PDF text extraction with hand-written rules) | Index page: `https://www.warwickri.gov/359` (redirects to `/359/Thayer-Warburton-Ice-Arenas`). Current PDFs: `https://www.warwickri.gov/DocumentCenter/View/9041/THAYER-ARENA-WINTER-PUBLIC-SKATING`, `https://www.warwickri.gov/DocumentCenter/View/9042/Thayer-WINTER-BREAK-Schedule` | `User-agent: *` disallows `/Calendar.aspx` (only for the AI-bot group), `/common/modules/icalendar/`, search, RSS and similar paths. Nothing blocks `/359` or `/DocumentCenter/`. `Crawl-delay: 10`. ClaudeBot/GPTBot are blocked from the listed paths only. | PDF 9041: "EFFECTIVE 12/4/26 … GENERAL PUBLIC FRIDAYS - 3:45 PM - 5:00 PM SATURDAYS - 3:30 PM - 5:00 PM SUNDAYS - 1:00 PM - 2:30 PM" | confirmed |
| West Warwick Civic Center (Benny Magiera Ice Rink) | west-warwick | https://westwarwickri.gov/?SEC=706EFDDE-B8A8-457B-8035-C96BC10019E1&Type=B_BASIC | Town CMS page that sends people to **Facebook**. The page also has a base64-embedded **image** of "open time slots". | no | manual | none (Facebook page: https://www.facebook.com/WestWarwickCivicCenterBennyMagieraIceRink) | `User-agent: *` `Disallow:` (everything allowed), `Crawl-delay: 10`. AI training bots (GPTBot, ClaudeBot, CCBot…) are disallowed from `/`. | "See Facebook link below for updated schedules for Stick & Puck & Public Ice Skating." | confirmed |
| Washington Trust Community Skating Center (Westerly) | westerly | https://townofwesterly.playbypoint.com/programs?facility_id=1486 | **PlayByPoint** (server-rendered Rails HTML; no public JSON or iCal found) | yes | html-list (PlayByPoint program page, one per program) | Public Skate: `https://townofwesterly.playbypoint.com/programs/public-skatewesterly26-27`. Stick Time: `https://townofwesterly.playbypoint.com/programs/stick-time26-27`. Pond Hockey: `https://townofwesterly.playbypoint.com/programs/pond-hockey26-27`. Beginner's Pond Hockey: `https://townofwesterly.playbypoint.com/programs/beginner-s-pond-hockey-26-27` | Cloudflare-managed. `User-agent: *` `Allow: /`, `Content-Signal: search=yes,ai-train=no,use=reference`. Disallows only `/reservations/*`, `/home`, `/users/`, `/magic_links`, `/mfa/`. `/programs/*` is allowed. AI training bots (ClaudeBot, GPTBot…) are disallowed from `/`. | "Upcoming sessions Wed, Dec 16 03:00 PM - 05:00 PM open Thu, Dec 17 01:00 PM - 05:00 PM open" | confirmed |
| Adelard Arena (Woonsocket) | adelard | https://www.adelardarena.com/public-skating (Webflow). Full schedule: https://schedule.bondsports.co/schedule/Adelard-Arena-Master-Calendar | **Bond Sports** (bondsports.co). The master calendar is a Next.js app with every slot embedded as JSON in the RSC payload (`self.__next_f.push`). | yes | html-embedded JSON (Bond Sports RSC). New strategy name suggested: `bondsports` | `https://schedule.bondsports.co/schedule/Adelard-Arena-Master-Calendar` (Bond org 429, facility 471, space 5464 "Adelard Arena") | schedule.bondsports.co/robots.txt returns **404**, so no restrictions. www.adelardarena.com/robots.txt could not be fetched (Firecrawl failed twice), so its stance is **uncertain**. | slot JSON: `"title":"Christmas Holiday Public Skate Sessions - Mon - 12:00 pm" … "startDate":"2026-12-21T00:00:00.000Z","startTime":"12:00:00" … "endTime":"14:30:00"` | confirmed (feed); likely (window is ~30 days) |

## Notes per rink

### thayer: Thayer Arena, Warwick (partial, manual)
- The schedule lives in PDFs attached at the bottom of the city page, under "Attachment". Today's links are `DocumentCenter/View/9041/...` (winter, "EFFECTIVE 12/4/26"), `DocumentCenter/View/9042/...` (winter break, Dec 26–Jan 3) and an older `DocumentCenter/View/447/...` (last season, Feb 2026 break dates). **The document IDs change every season**, so a scraper has to rediscover them from the `/359` page by finding `a[href*="/DocumentCenter/View/"]` inside the Attachment list. Fixture `fixtures/thayer.html` is the rawHtml of that page.
- Fetching quirk: Firecrawl returned 404 twice for `https://www.warwickri.gov/359/Thayer-Warburton-Ice-Arenas`, including from cache, while `https://www.warwickri.gov/359` returned 200 and resolved to the same canonical URL. Use `/359`.
- The PDFs have a text layer, so text extraction works. The content is free-form flyer text with no year (dates look like "DECEMBER 26 3:30 PM-5:00 PM").
  - Weekly recurring rules are written as day names: "FRIDAYS - 3:45 PM - 5:00 PM". Adult skate reads "MONDAY/WEDNESDAY/FRIDAY 8:00 AM - 11:00 AM".
  - Exceptions are written as "NO SKATING MONDAYS - 12/7, 12/14 & 12/21".
  - The break PDF lists one-off dates: "DECEMBER 28 2:00 PM - 3:30 PM", "JANUARY 2 3:30 PM - 5:00 PM".
- Time formats vary: "1:00 PM-2:30PM", "3:45 PM - 5:15 PM", with dash and spacing differences. Timezone is implicit (America/New_York).
- No public-calendar feed exists for the rink. The site-wide CivicPlus calendar is under `/Calendar.aspx` and `/common/modules/icalendar/`, and robots.txt disallows `/common/modules/icalendar/` for every crawler.
- Recommendation: treat as manual. Optionally detect PDF link changes (new DocumentCenter IDs) to alert a human. Session types: General Public, Adult Public (18+). There is no stick & puck or open hockey listed.

### west-warwick: West Warwick Civic Center (no)
- Confirmed: the town page points to Facebook for Stick & Puck and Public Skating schedules. The only other schedule content is a base64 PNG image ("Ice Rink - Current open time slots August 30th - March 31st"), which shows rental slots, not public sessions.
- The rawHtml has no iframe, Google Calendar, .ics, DaySmart, Bond or PlayByPoint references.
- Facebook posts give weekly text schedules, for example "Stick N Puck is every Monday & Thursday 5:30-6:15 AM. Drop ins Wednesday 8 PM, Friday 9:15 PM, Sunday 10:30 AM". Facebook is login-walled and against ToS to scrape, so this rink is manual only. No fixture saved.

### westerly: Washington Trust Community Skating Center (yes, html-list)
- Platform: PlayByPoint white-label site `townofwesterly.playbypoint.com` (facility_id 1486). The town Recreation page (westerlyri.gov/173/Recreation) links here.
- Program index: `https://townofwesterly.playbypoint.com/programs?facility_id=1486`. It links to one page per program, and the slugs carry a season suffix (`...26-27`). **The slugs will change next season**, so discover them from the index: `a[href^="/programs/"]` or the absolute equivalents, under category headings "Hockey Drop-Ins", "Public Skate", "Clinic", "Curling".
- Each program page is server-rendered and needs no JavaScript. The "Upcoming sessions" carousel holds one card per session:
  ```html
  <div class="pbc black card auto height openClinicBookingModal" data-id="4963306" data-openable="false">
    ... <div class="text big semi bold header_font">Wed, Dec 16</div>
        <div class="meta">03:00 PM - 05:00 PM</div>
        ... <div class="... pbc_reservation_status_text open">...<span>open</span>
  ```
  - `data-id` is a stable session id.
  - The date format is `Ddd, Mon DD` with **no year**. Infer the year by rolling forward from the scrape date (Dec → Jan is next year).
  - The time format is `hh:mm AM - hh:mm PM` (12-hour, zero-padded).
  - Status is a word such as "open". Expect "full" or "closed" variants too (not observed).
  - Timezone is implicit (America/New_York, the facility's local time).
- The event title comes from the page `<title>` (" Public skate - Public Skate ") or the H1. Session type is per page, so map program to type: Public Skate → public skate; Stick Time → stick & puck; Pond Hockey / Beginner's Pond Hockey → open hockey / drop-in.
- The page lists about 2.5 months ahead: Public Skate ran Dec 16 to Feb 28, about 70 sessions, and Stick Time ran to Mar 7. Recurring sessions are expanded into individual dated cards; there are no RRULEs.
- Prices are on the page (Adult $10, Child/Senior $7, plus skate rental $17/$14).
- No JSON endpoint or iCal was found: no `data-react-props` with session data, no .ics. The booking modal needs login, but the session list does not.
- Fixture: `fixtures/westerly.html` is the full rawHtml of the Public Skate program page (183,558 bytes, untrimmed).

### adelard: Adelard Arena (yes, Bond Sports embedded JSON)
- adelardarena.com (Webflow, Black Bear Sports Group) links to a Bond Sports public schedule: `https://schedule.bondsports.co/schedule/Adelard-Arena-Master-Calendar`. Per-program registration lives at `bondsports.co/activity/programs/CO_ED-adult-ICE_SKATING/15877/season/<name>/<seasonId>`, where program 15877 is "Public Skating".
- The schedule page is Next.js (app router). All data is in the last `<script>self.__next_f.push([1,"7:[...]"])</script>` chunk. To extract it:
  1. Regex all `self\.__next_f\.push\(\[1,"(.*?)"\]\)</script>`.
  2. JSON-decode the last match as a JS/JSON string.
  3. Strip the leading `7:`.
  4. `JSON.parse` the rest. The data is at `arr[1][3].initialData`.
- `initialData` keys:
  - `config` has `timezone: "America/New_York"`, `orgIds:[429]`, `facilityIds:[471]`, `extendedFetchDays: 30` and `keepPastEventsDays: 0`.
  - `slots[]` has 388 slots on 2026-12-16, covering 2026-12-15 to 2027-01-13.
  - `cachedAt` and `expiresAt` show a server cache of about 24h.
- Slot fields: `id`, `title`, `slotType` ("internal" or "maintenance"), `startDate` and `endDate` (**date only, encoded as `YYYY-MM-DDT00:00:00.000Z`**), `startTime` and `endTime` (local wall time `HH:MM:SS`), `timezone` (often null, so fall back to config.timezone), `space{id,name}`, `children[]` (nested Ice Cut maintenance slots), `series.frequency` ("weekly" or "none"), `programName`, `sessionName`, `programMetadata{programId, name, linkSEO, registrationStartDate…}`, `resolvedPublicNotes`, and `event{startDate,endDate}`. The `event` dates are **true UTC instants**, e.g. `2026-12-21T17:00:00.000Z` = 12:00 EST.
- **Filter on `programName.trim() == "Public Skating"`** (or `programMetadata.programId == 15877`), not on titles.
  - Titles carry a templated suffix ("- Wed - 12:00 pm") that is **wrong for some instances**. For example, 2026-12-26 (a Saturday) is titled "…- Wed - 12:00 pm", and 2027-01-02 starts 14:00 but is titled "…- Sat - 12:00 pm". Always use `startDate`/`startTime`, or `event.startDate`.
  - "Academy Optional Open Skate" is a private academy block (no programName), not public.
  - "Wednesday Night Scrimmages" belongs to programName "Wednesday Night FoundryGITG", an adult program (likely registration, not open drop-in).
  - The site lists a "Stick and Puck" drop-in program, but no stick & puck slots appeared in the current 30-day window.
- Recurring events: every occurrence is its own slot. `series.frequency` is informational only.
- Skip `slotType == "maintenance"` and children.
- Fixture: `fixtures/adelard.html`. The original page was 799,660 bytes, over the 400KB limit, so it was **trimmed**. The HTML is unchanged except the final RSC chunk, which was re-encoded with `slots` reduced from 388 to 59: all 19 public skate, open skate and scrimmage slots plus the first 40 other slots, sorted by date and time. The chunk keeps the same `7:` prefix and the same JSON-string escaping, so the extraction steps above work on it. The server-rendered day list in the HTML body is the original (it still says "388 events").
- No separate public JSON API was found in the page; the HTML is the feed. A DaySmart-style REST endpoint was not verified, so don't guess one.
