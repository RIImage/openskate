import type { RinkSessionKind } from "../types";

/**
 * Where each Rhode Island rink publishes public sessions, and how we read it.
 * Research and evidence: docs/research/rink-sources.md.
 */
export type FeedConfig =
  | {
      parser: "ical";
      url: string;
      /** Every event in this calendar is this kind (the rink runs one calendar per session type). */
      kind?: RinkSessionKind;
      /** Shown on the card when the feed's own titles are unhelpful ("Open"). */
      title?: string;
    }
  | {
      parser: "playbypoint";
      /** Program index. Program slugs change each season, so they are discovered here. */
      indexUrl: string;
      /** Used when the index can't be read. */
      fallbackUrls: string[];
    }
  | { parser: "bondsports"; url: string }
  | {
      parser: "finnly";
      url: string;
      /**
       * FinnlyConnect's robots.txt disallows all bots. We read a Finnly page only with the rink's
       * written permission, recorded here, and only that exact URL.
       */
      permission: string;
    };

/** Exact URLs a rink has permitted us to read despite a robots.txt that disallows bots. */
export function permittedUrls(sources: RinkSourceConfig[]): Set<string> {
  const out = new Set<string>();
  for (const source of sources) for (const feed of source.feeds) if (feed.parser === "finnly" && feed.permission.trim()) out.add(feed.url);
  return out;
}

export type RinkSourceConfig = {
  rinkId: string;
  slug: string;
  /** The page a skater should check. "Confirm with rink" links here. */
  scheduleUrl: string;
  /** Empty when the schedule can't be read automatically: an admin enters sessions by hand. */
  feeds: FeedConfig[];
  /** Why there is no feed, or a caveat shown with the sessions. */
  note: string | null;
};

const ical = (id: string) => `https://calendar.google.com/calendar/ical/${encodeURIComponent(id)}/public/basic.ics`;

export const RINK_SOURCES: RinkSourceConfig[] = [
  {
    rinkId: "33333333-3333-4333-8333-333333333333",
    slug: "cranston",
    scheduleUrl: "https://www.cvmrink.com/public",
    feeds: [
      { parser: "ical", url: ical("13e1f59521b50f503295cd8a2fad040c16a5f5e244033ef5874cdec3f2a90a0f@group.calendar.google.com"), kind: "stick_puck" },
      { parser: "ical", url: ical("a2f5d1296a00a288bae699cf743e11f902fcba21604427a2d38421ed059720c2@group.calendar.google.com"), kind: "public_skate" },
      { parser: "ical", url: ical("23693dd81aaf7826cbd378dc2abe175bdc20485bdcffa16b992261f10dc8efde@group.calendar.google.com"), kind: "public_skate" },
      { parser: "ical", url: ical("8f6fc3a6b1030569b801add9c6a18b34b5fd197074b977dbda567b170ce2077b@group.calendar.google.com"), kind: "public_skate" },
    ],
    note: null,
  },
  {
    rinkId: "77777777-7777-4777-8777-777777777777",
    slug: "meehan",
    scheduleUrl: "https://brownrec.com/facilities/meehan-auditorium/5",
    feeds: [{ parser: "ical", url: ical("c_1mef66cpknati9d8ajeoe0e298@group.calendar.google.com"), kind: "public_skate", title: "Recreational skate" }],
    note: "Brown University rink. Check with Brown whether you need a Brown ID.",
  },
  {
    rinkId: "d02a814c-65c5-4d47-8fc4-fadfcfc88c2f",
    slug: "westerly",
    scheduleUrl: "https://townofwesterly.playbypoint.com/programs?facility_id=1486",
    feeds: [
      {
        parser: "playbypoint",
        indexUrl: "https://townofwesterly.playbypoint.com/programs?facility_id=1486",
        fallbackUrls: [
          "https://townofwesterly.playbypoint.com/programs/public-skatewesterly26-27",
          "https://townofwesterly.playbypoint.com/programs/stick-time26-27",
          "https://townofwesterly.playbypoint.com/programs/pond-hockey26-27",
          "https://townofwesterly.playbypoint.com/programs/beginner-s-pond-hockey-26-27",
        ],
      },
    ],
    note: null,
  },
  {
    rinkId: "6750728a-43df-46f4-8bc5-51a8874387c2",
    slug: "adelard",
    scheduleUrl: "https://schedule.bondsports.co/schedule/Adelard-Arena-Master-Calendar",
    feeds: [{ parser: "bondsports", url: "https://schedule.bondsports.co/schedule/Adelard-Arena-Master-Calendar" }],
    note: null,
  },
  // Manual rinks: no feed we may read. An admin adds sessions by hand.
  {
    rinkId: "66666666-6666-4666-8666-666666666666",
    slug: "boss",
    scheduleUrl: "https://boss.finnlyconnect.com/schedule/376",
    feeds: [{ parser: "finnly", url: "https://boss.finnlyconnect.com/schedule/376", permission: "Permission from the rink to list its public sessions, recorded 2026-12-16 (Open Skate owner)." }],
    note: null,
  },
  {
    rinkId: "a16a53ab-90df-4f1c-85b9-eb145738e6c3",
    slug: "smithfield",
    scheduleUrl: "https://www.smithfieldri.gov/departments/ice-rink/ice-rink-schedule",
    feeds: [{ parser: "finnly", url: "https://smithfield.finnlyconnect.com/schedule/361", permission: "Permission from the rink to list its public sessions, recorded 2026-12-16 (Open Skate owner)." }],
    note: null,
  },
  {
    rinkId: "55555555-5555-4555-8555-555555555555",
    slug: "lynch",
    scheduleUrl: "https://risc.finnlyconnect.com/schedule/180",
    feeds: [{ parser: "finnly", url: "https://risc.finnlyconnect.com/schedule/180", permission: "Permission from the rink to list its public sessions, recorded 2026-12-16 (Open Skate owner)." }],
    note: null,
  },
  {
    rinkId: "cd587da0-8a50-49e6-8e73-57399f6e6284",
    slug: "ri-sports-center",
    scheduleUrl: "https://www.risportscenter.com/programs-1/public-skate/",
    feeds: [{ parser: "finnly", url: "https://risc.finnlyconnect.com/schedule/179", permission: "Permission from the rink to list its public sessions, recorded 2026-12-16 (Open Skate owner)." }],
    note: null,
  },
  {
    rinkId: "11111111-1111-4111-8111-111111111111",
    slug: "thayer",
    scheduleUrl: "https://www.warwickri.gov/359",
    feeds: [],
    note: "Schedule is a PDF flyer.",
  },
  {
    rinkId: "22222222-2222-4222-8222-222222222222",
    slug: "west-warwick",
    scheduleUrl: "https://westwarwickri.gov/?SEC=706EFDDE-B8A8-457B-8035-C96BC10019E1&Type=B_BASIC",
    feeds: [],
    note: "Schedule is posted on Facebook.",
  },
  {
    rinkId: "d1410dad-9be2-45f0-819d-995ff9f6c277",
    slug: "levy",
    scheduleUrl: "https://m.facebook.com/pages/Levy-Ice-Rink/131247790271741",
    feeds: [],
    note: "No website. Call the rink at 401-568-8615.",
  },
  {
    rinkId: "93cd9817-b6d0-4a11-8418-a12345db156e",
    slug: "cabot",
    scheduleUrl: "https://www.hilltopsports.org/",
    feeds: [],
    note: "Schedule is an image flyer.",
  },
  {
    rinkId: "1b3211d4-9b2c-490c-8e37-5d829312d8e5",
    slug: "portsmouth-abbey",
    scheduleUrl: "https://www.portsmouthabbey.org/athletic-facilities",
    feeds: [],
    note: "No public schedule online.",
  },
  {
    rinkId: "44444444-4444-4444-8444-444444444444",
    slug: "schneider",
    scheduleUrl: "https://app.rectimes.com/schneiderarena",
    feeds: [],
    note: "The online schedule lists team and rental ice only.",
  },
];

export function sourceForRink(rinkId: string): RinkSourceConfig | null {
  return RINK_SOURCES.find((source) => source.rinkId === rinkId) ?? null;
}

/** "cvmrink.com" from a URL, for "From cvmrink.com". */
export function sourceHost(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}
