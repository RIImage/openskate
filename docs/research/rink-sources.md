# Rhode Island rink schedule sources

Researched 2026-12-16 with live Firecrawl fetches (rink sites are blocked from the build container).
Details, evidence and parser notes per rink: [groupA](rink-sources-groupA.md) (Cranston, Levy, Boss, Cabot, RI Sports Center),
[groupB](rink-sources-groupB.md) (Lynch, Portsmouth Abbey, Meehan, Schneider, Smithfield),
[groupC](rink-sources-groupC.md) (Thayer, West Warwick, Westerly, Adelard).
The scraper's config is `shared/rink-scrapers/sources.ts`; fixtures are in `shared/rink-scrapers/fixtures/`.

Verdicts: **yes** = public sessions are machine-readable and we read them. **partial** = machine-readable, but blocked or empty. **no** = nothing to read; an admin adds sessions by hand.

| Rink | Schedule URL | Platform | Scrapable | Parser | robots.txt | Evidence |
|---|---|---|---|---|---|---|
| Cranston Veterans Memorial | https://www.cvmrink.com/public | Squarespace page embedding 4 Google Calendars (Stick & Puck, Public Skating, Adult Skate, Rock'n Skate) | **yes** | `ical`, kind fixed per calendar | cvmrink.com allows `/public`; feeds are Google Calendar subscription URLs | "10am to 12pm, Stick & Puck, Calendar: Stick & Puck … December 15, 2026" |
| Meehan Auditorium (Brown) | https://brownrec.com/facilities/meehan-auditorium/5 | Google Calendar "Meehan: University Skate" | **yes** (Brown ID may be required) | `ical`, kind public_skate, closures dropped | brownrec.com allows (Crawl-delay 30) | Feed SUMMARYs "Recreation Ice Skating", "Open", "Closed"; weekly RRULEs with EXDATEs. The feed currently ends in Nov 2026 |
| Washington Trust, Westerly | https://townofwesterly.playbypoint.com/programs?facility_id=1486 | PlayByPoint (server-rendered HTML) | **yes** | `playbypoint`: program slugs discovered from the index each run | `User-agent: *` allows `/programs/*` (AI training bots disallowed; we identify as OpenSkateBot) | "Upcoming sessions Wed, Dec 16 03:00 PM - 05:00 PM open" |
| Adelard Arena | https://schedule.bondsports.co/schedule/Adelard-Arena-Master-Calendar | Bond Sports (Next.js, JSON embedded in page) | **yes** | `bondsports`: classified by programName | schedule.bondsports.co has no robots.txt (404) | 388 slots; programName "Public Skating" (program 15877) |
| Boss Ice Arena | https://www.bossicearena.com/public-skating-programs | FinnlyConnect (`boss.finnlyconnect.com/schedule/376`, JSON in page) | yes | finnly (permission) | finnlyconnect.com disallows all bots; **the rink gave written permission (recorded 2026-12-16)**, so we read only its exact schedule URL | Event types "Public Skate", "Public Hockey", "Figure Skate- Open to Public! $10" |
| Smithfield Municipal | https://www.smithfieldri.gov/departments/ice-rink/ice-rink-schedule | FinnlyConnect (`smithfield.finnlyconnect.com/schedule/361`) | yes | finnly (permission) | finnlyconnect.com disallows all bots; **the rink gave written permission (recorded 2026-12-16)**, so we read only its exact schedule URL | "Public Skate" (49 events), "Public Hockey" (25) |
| Dennis M. Lynch Arena | https://lyncharena.com/ | FinnlyConnect (`risc.finnlyconnect.com/schedule/180`) | yes | finnly (permission) | finnlyconnect.com disallows all bots; **the rink gave written permission (recorded 2026-12-16)**, so we read only its exact schedule URL | Only ICE RENTAL, ADULT LEAGUE, GAME, LTS… |
| RI Sports Center | https://www.risportscenter.com/programs-1/public-skate/ | FinnlyConnect (`risc.finnlyconnect.com/schedule/179`) | yes | finnly (permission) | finnlyconnect.com disallows all bots; **the rink gave written permission (recorded 2026-12-16)**, so we read only its exact schedule URL | 1,356 events, all rentals/leagues; public page says "Dates and Times Coming Soon!" |
| Thayer Arena | https://www.warwickri.gov/359 | City page linking PDF flyers | no (PDF, no year, prose exceptions) | manual | allows `/359`, `/DocumentCenter/` (Crawl-delay 10) | "General public Fri 3:45–5:00, Sat 3:30–5:00, Sun 1:00–2:30" (PDF effective 12/4/26) |
| West Warwick Civic Center | https://westwarwickri.gov/?SEC=706EFDDE-B8A8-457B-8035-C96BC10019E1&Type=B_BASIC | Town page → Facebook | no | manual | n/a | "See Facebook link below for updated schedules for Stick & Puck & Public Ice Skating." |
| June Rockwell Levy | https://m.facebook.com/pages/Levy-Ice-Rink/131247790271741 | Facebook + phone only | no | manual | n/a | No official site; third-party listing (unverified) "Sundays, from 11AM to 11:50AM" |
| Cabot Memorial (St. George's) | https://www.hilltopsports.org/ | One image flyer | no | manual | allows `/` (Crawl-delay 5) | OCR of flyer: Saturdays Nov 28, Dec 19, Jan 2, Jan 9, $10 for 2 hours |
| Portsmouth Abbey | https://www.portsmouthabbey.org/athletic-facilities | School site, team games only | no | manual | allows all | Only old third-party mentions (public skate Sundays 2–4pm, $5) |
| Schneider Arena (PC) | https://app.rectimes.com/schneiderarena | RecTimes JS app | no (team/rental ice only) | manual | allows all | Checked week had only team and rental bookings |

**Totals:** 8 automatic (Cranston, Meehan, Westerly, Adelard, plus Boss, Smithfield, Lynch and RI Sports Center through FinnlyConnect with the rinks' permission; Lynch and RI Sports Center list no public sessions yet, so they show nothing until they do) · 6 with nothing machine-readable (manual).

## Policy decisions

- **robots.txt is honored at run time.** The scraper fetches `<origin>/robots.txt` for every host it reads and skips the feed if our agent (`OpenSkateBot`) is disallowed. FinnlyConnect disallows all bots. Boss, Smithfield, Lynch and RI Sports Center each gave the owner permission to list their public sessions (2026-12-16). The permission is recorded on each feed in `shared/rink-scrapers/sources.ts` (`permission`), and the scraper skips the robots check **only** for those exact schedule URLs (a redirect elsewhere is checked again). Any other Finnly rink stays manual until it agrees. Public vs private is decided per event: the event type must be a public session and the account must be the public or the rink itself, so a "Public Skate" slot booked by a named group is left out.
- **Google Calendar `.ics` URLs** are calendar subscription endpoints published for calendar apps, not crawl targets. calendar.google.com's robots.txt disallows crawling the site in general. We read the public `basic.ics` subscription feeds that each rink embeds on its own site, once a day. This is a judgment call; if you disagree, set those rinks to off in admin.
- **Fetch rate:** one run per day (Vercel Hobby cron limit) plus admin "Refresh now". Each run makes at most about 10 requests across all rinks.
- **Fallback:** a rink whose fetch fails keeps its last good sessions; nothing is invented. Manual rinks show only sessions an admin entered.

## Independent verification

A separate agent re-fetched Cranston, Westerly, Adelard, Boss (robots.txt) and West Warwick on 2026-12-16 and confirmed all five verdicts. See [rink-sources-skeptic.md](rink-sources-skeptic.md). The Westerly index links to program pages with absolute URLs only; `playByPointProgramLinks` handles that, and a fixture test (`westerly-index.html`) covers it.
