import { addMinutes, nextWeekdayAt } from "./time";
import type {
  Contact,
  Group,
  GuestSkater,
  JoinRequest,
  Profile,
  Rink,
  RosterEntry,
  Skate,
  SkateTeam,
} from "./types";

export const DEMO_ADMIN = {
  email: "joseph.morel@openskate.demo",
  password: "demo-admin",
  name: "Joseph Morel",
};

export const DEMO_CAPTAIN = {
  email: "dana.ricci@openskate.demo",
  password: "demo-captain",
  name: "Dana Ricci",
  slug: "ricci",
  token: "7f3c9a2e4b81d6c0a5e8",
};

export const IDS = {
  admin: "1a0e5c44-2b18-4d77-8f01-9c6d3e2a7b55",
  captain: "8c1a0b2e-7d44-4e1a-9c31-6f0a2b9d4e11",
  groupTuesday: "a11a0001-0000-4000-8000-000000000001",
  groupWarwick: "a11a0002-0000-4000-8000-000000000002",
  rinkThayer: "11111111-1111-4111-8111-111111111111",
  rinkWestWarwick: "22222222-2222-4222-8222-222222222222",
  rinkCranston: "33333333-3333-4333-8333-333333333333",
  rinkSchneider: "44444444-4444-4444-8444-444444444444",
  rinkLynch: "55555555-5555-4555-8555-555555555555",
  rinkBoss: "66666666-6666-4666-8666-666666666666",
  rinkMeehan: "77777777-7777-4777-8777-777777777777",
  rinkCanton: "99999999-9999-4999-8999-999999999999",
  rinkMarlborough: "88888888-8888-4888-8888-888888888888",
  rinkBolton: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  skateThursday: "b1000001-0000-4000-8000-000000000001",
  skateSunday: "b1000002-0000-4000-8000-000000000002",
  skateSaturday: "b1000003-0000-4000-8000-000000000003",
  skateTuesday: "b1000004-0000-4000-8000-000000000004",
  skateCanton: "b1000005-0000-4000-8000-000000000005",
  skateMarlborough: "b1000006-0000-4000-8000-000000000006",
  guestTaylor: "f1000001-0000-4000-8000-000000000001",
  guestJamie: "f1000002-0000-4000-8000-000000000002",
  joinTaylor: "e1000001-0000-4000-8000-000000000001",
  joinJamie: "e1000002-0000-4000-8000-000000000002",
} as const;

const created = "2026-10-01T15:00:00.000Z";

export function sampleRinks(): Rink[] {
  return [
    rink(IDS.rinkThayer, "Thayer Arena", "975 Sandy Lane", "Warwick", "RI", 41.7234, -71.4231),
    rink(IDS.rinkWestWarwick, "West Warwick Civic Center", "100 Factory Street", "West Warwick", "RI", 41.6968, -71.5215),
    rink(IDS.rinkCranston, "Cranston Veterans Memorial Rink", "900 Phenix Avenue", "Cranston", "RI", 41.7698, -71.4702),
    rink(IDS.rinkSchneider, "Schneider Arena", "331 Huxley Avenue", "Providence", "RI", 41.8434, -71.4378),
    rink(IDS.rinkLynch, "Dennis M. Lynch Arena", "25 Andrew Ferland Way", "Pawtucket", "RI", 41.8678, -71.3855),
    rink(IDS.rinkBoss, "Boss Ice Arena", "1 Keaney Road", "Kingston", "RI", 41.4869, -71.5254),
    rink(IDS.rinkMeehan, "Meehan Auditorium", "225 Hope Street", "Providence", "RI", 41.8303, -71.4004),
    rink(IDS.rinkCanton, "Canton Ice House", "50 Shawmut Road", "Canton", "MA", 42.158, -71.121),
    rink(IDS.rinkMarlborough, "New England Sports Center", "121 Donald Lynch Boulevard", "Marlborough", "MA", 42.3406, -71.5918),
    rink(IDS.rinkBolton, "Bolton Ice Palace", "145 South Road", "Bolton", "CT", 41.768, -72.433),
  ];
}

function rink(
  id: string,
  name: string,
  address: string,
  city: string,
  region: string,
  lat: number,
  lng: number,
): Rink {
  return { id, name, address, city, region, lat, lng, createdBy: null };
}

export function sampleProfiles(): Profile[] {
  return [
    {
      id: IDS.admin,
      role: "admin",
      fullName: DEMO_ADMIN.name,
      email: DEMO_ADMIN.email,
      username: "joseph",
      inviteToken: null,
      active: true,
      phone: null,
      emailOptOut: false,
      unsubscribeToken: "unsub_joseph_admin",
      paymentInstructions: null,
      createdAt: created,
    },
    {
      id: IDS.captain,
      role: "captain",
      fullName: DEMO_CAPTAIN.name,
      email: DEMO_CAPTAIN.email,
      username: DEMO_CAPTAIN.slug,
      inviteToken: DEMO_CAPTAIN.token,
      active: true,
      phone: "+14015550100",
      emailOptOut: false,
      unsubscribeToken: "unsub_dana_ricci",
      paymentInstructions: "Venmo @DanaRicciHockey\nPayPal.me/danaricci — put your name in the note.",
      createdAt: created,
    },
  ];
}

export function sampleGroups(): Group[] {
  return [
    {
      id: IDS.groupTuesday,
      captainId: IDS.captain,
      name: "Tuesday Regulars",
      weeklyReminderEnabled: true,
      createdAt: created,
    },
    {
      id: IDS.groupWarwick,
      captainId: IDS.captain,
      name: "Warwick Night",
      weeklyReminderEnabled: false,
      createdAt: created,
    },
  ];
}

type Person = {
  id: string;
  name: string;
  email: string;
  phone: string;
  groupId: string;
  regular: boolean;
  goalie: boolean;
};

const people: Person[] = [
  ["c1000001-0000-4000-8000-000000000001", "Matt Pelletier", "matt.pelletier@example.com", "+14015550101", IDS.groupTuesday, true, false],
  ["c1000002-0000-4000-8000-000000000002", "Chris Nadeau", "chris.nadeau@example.com", "+14015550102", IDS.groupTuesday, true, false],
  ["c1000003-0000-4000-8000-000000000003", "Erin Souza", "erin.souza@example.com", "+14015550103", IDS.groupTuesday, true, false],
  ["c1000004-0000-4000-8000-000000000004", "Jordan Blake", "jordan.blake@example.com", "+14015550104", IDS.groupTuesday, true, false],
  ["c1000005-0000-4000-8000-000000000005", "Sam Pires", "sam.pires@example.com", "+14015550105", IDS.groupTuesday, true, false],
  ["c1000006-0000-4000-8000-000000000006", "Alex Costa", "alex.costa@example.com", "+14015550106", IDS.groupWarwick, true, false],
  ["c1000007-0000-4000-8000-000000000007", "Riley Duarte", "riley.duarte@example.com", "+14015550107", IDS.groupWarwick, false, false],
  ["c1000008-0000-4000-8000-000000000008", "Pat McKenna", "pat.mckenna@example.com", "+14015550108", IDS.groupWarwick, false, true],
  ["c1000009-0000-4000-8000-000000000009", "Casey Lopes", "casey.lopes@example.com", "+14015550109", IDS.groupWarwick, false, false],
  ["c1000010-0000-4000-8000-000000000010", "Morgan Silva", "morgan.silva@example.com", "+14015550110", IDS.groupWarwick, true, false],
].map(([id, name, email, phone, groupId, regular, goalie]) => ({
  id: id as string,
  name: name as string,
  email: email as string,
  phone: phone as string,
  groupId: groupId as string,
  regular: Boolean(regular),
  goalie: Boolean(goalie),
}));

export function sampleContacts(): Contact[] {
  return people.map((person) => ({
    id: person.id,
    captainId: IDS.captain,
    groupId: person.groupId,
    fullName: person.name,
    email: person.email,
    phone: person.phone,
    isRegular: person.regular,
    isGoalie: person.goalie,
    emailOptOut: false,
    unsubscribeToken: `unsub_${person.id.slice(0, 8)}`,
    createdAt: created,
  }));
}

const SAMPLE_SKATE_IDS = [
  IDS.skateThursday,
  IDS.skateSunday,
  IDS.skateSaturday,
  IDS.skateTuesday,
  IDS.skateCanton,
  IDS.skateMarlborough,
] as const;

export function sampleTeams(): SkateTeam[] {
  return SAMPLE_SKATE_IDS.flatMap((skateId, skateIndex) =>
    [
      { name: "White", jerseyColor: "White" },
      { name: "Dark", jerseyColor: "Dark" },
    ].map((team, teamIndex) => ({
      id: `71000001-0000-4000-8000-${String(skateIndex * 2 + teamIndex + 1).padStart(12, "0")}`,
      skateId,
      name: team.name,
      jerseyColor: team.jerseyColor,
      sortOrder: teamIndex,
    })),
  );
}

export function sampleTeamId(skateId: string, side: RosterEntry["team"]): string | null {
  if (side !== "light" && side !== "dark") return null;
  const name = side === "light" ? "White" : "Dark";
  return sampleTeams().find((team) => team.skateId === skateId && team.name === name)?.id ?? null;
}

export function sampleSkates(now = new Date()): Skate[] {
  const thursday = nextWeekdayAt(4, 20, 0, now);
  const sunday = nextWeekdayAt(0, 18, 0, now);
  const saturday = nextWeekdayAt(6, 21, 0, now);
  const tuesday = nextWeekdayAt(2, 20, 30, now);
  const wednesday = nextWeekdayAt(3, 20, 15, now);
  const friday = nextWeekdayAt(5, 21, 0, now);
  return [
    skate(IDS.skateThursday, "Thursday B at Thayer", thursday, IDS.rinkThayer, IDS.groupWarwick, 2000, 14, "B", true, "Run by Dana. Bring a dark and a light jersey if you have both.", "This skate: Venmo @ThayerThursday. Apple Cash 401-555-0100.", 2, 0),
    skate(IDS.skateSunday, "Sunday mixed at West Warwick", sunday, IDS.rinkWestWarwick, null, 1500, 20, "Mixed", true, "Half-ice warmup, then full scrimmage.", null, 2, 0),
    skate(IDS.skateSaturday, "Saturday A at Schneider", saturday, IDS.rinkSchneider, null, 2500, 12, "A", true, "A skate. Goalies play free.", null, 2, 0),
    skate(IDS.skateTuesday, "Tuesday regulars", tuesday, IDS.rinkCranston, IDS.groupTuesday, 1500, 10, "B", false, "Private. Regulars first.", null, 2, 0),
    skate(IDS.skateCanton, "Wednesday C in Canton", wednesday, IDS.rinkCanton, null, 1800, 16, "C", true, "Just over the MA line. Easy pace.", null, 2, 0),
    skate(IDS.skateMarlborough, "Friday A in Marlborough", friday, IDS.rinkMarlborough, null, 3000, 18, "A", true, "Outside the default 40-mile radius.", null, 2, 0),
  ];
}

function skate(
  id: string,
  title: string,
  startsAt: string,
  rinkId: string,
  groupId: string | null,
  priceCents: number,
  totalSpots: number,
  skillLevel: Skate["skillLevel"],
  openToPublic: boolean,
  notes: string,
  paymentInstructions: string | null = null,
  goalieSpots = 2,
  goaliePriceCents = 0,
): Skate {
  return {
    id,
    captainId: IDS.captain,
    groupId,
    rinkId,
    title,
    startsAt,
    endsAt: addMinutes(startsAt, 90),
    priceCents,
    totalSpots,
    goalieSpots,
    goaliePriceCents,
    goaliePriceMode: "free",
    skillLevel,
    notes,
    paymentInstructions,
    openToPublic,
    openGoaliesToPublic: openToPublic,
    status: "scheduled",
    createdAt: created,
  };
}

export function sampleRoster(now = new Date()): RosterEntry[] {
  const contacts = sampleContacts();
  const byName = (name: string) => contacts.find((contact) => contact.fullName === name)!;
  const thursday: Array<[string, RosterEntry["status"], RosterEntry["team"], string | null]> = [
    ["Matt Pelletier", "in", "light", "White"],
    ["Chris Nadeau", "in", "light", "White"],
    ["Erin Souza", "in", "light", "White"],
    ["Morgan Silva", "in", "light", "White"],
    ["Jordan Blake", "in", "dark", "Black"],
    ["Sam Pires", "in", "dark", "Black"],
    ["Alex Costa", "in", "dark", "Black"],
    ["Riley Duarte", "pending", null, null],
    ["Casey Lopes", "pending", null, null],
    ["Pat McKenna", "out", null, null],
  ];
  const thursdayCaptains = new Set(["Erin Souza", "Jordan Blake"]);
  const thursdayPay: Record<string, { status: RosterEntry["paymentStatus"]; method: RosterEntry["paymentMethod"] }> = {
    "Matt Pelletier": { status: "unpaid", method: "cash" },
    "Chris Nadeau": { status: "paid", method: "app" },
    "Erin Souza": { status: "unpaid", method: "app" },
    "Morgan Silva": { status: "paid", method: "cash" },
    "Jordan Blake": { status: "unpaid", method: "cash" },
    "Sam Pires": { status: "unpaid", method: "app" },
    "Alex Costa": { status: "paid", method: "cash" },
  };
  const rows: RosterEntry[] = thursday.map(([name, status, team, jersey], index) => {
    const pay = thursdayPay[name];
    return rosterRow(
      `d1000001-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      IDS.skateThursday,
      byName(name),
      status,
      team,
      jersey,
      pay?.status ?? "unpaid",
      Boolean(team && thursdayCaptains.has(name)),
      pay?.method ?? null,
    );
  });
  rows.push(
    rosterRow("d1000002-0000-4000-8000-000000000001", IDS.skateSunday, byName("Erin Souza"), "in", "light", "White", "waived", true),
    rosterRow("d1000002-0000-4000-8000-000000000002", IDS.skateSunday, byName("Jordan Blake"), "in", "dark", "Black", "waived", true),
  );
  const tuesdayNames = ["Matt Pelletier", "Chris Nadeau", "Erin Souza", "Jordan Blake", "Sam Pires"];
  tuesdayNames.forEach((name, index) => {
    rows.push(
      rosterRow(
        `d1000004-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
        IDS.skateTuesday,
        byName(name),
        "pending",
        null,
        null,
        "waived",
      ),
    );
  });
  const taylor = sampleGuests().find((guest) => guest.id === IDS.guestTaylor)!;
  rows.push({
    id: "d1000002-0000-4000-8000-000000000003",
    skateId: IDS.skateSunday,
    contactId: null,
    guestSkaterId: taylor.id,
    fullName: taylor.fullName,
    email: taylor.email,
    phone: taylor.phone,
    status: "pending",
    role: "skater",
    teamId: null,
    team: null,
    jerseyColor: null,
    isTeamCaptain: false,
    paymentMethod: "app",
    paymentStatus: "unpaid",
    confirmToken: "cfm_taylor_sunday",
    emailOptOut: false,
    unsubscribeToken: taylor.unsubscribeToken,
    createdAt: created,
    updatedAt: now.toISOString(),
  });
  return rows;
}

function rosterRow(
  id: string,
  skateId: string,
  contact: Contact,
  status: RosterEntry["status"],
  team: RosterEntry["team"],
  jerseyColor: string | null,
  paymentStatus: RosterEntry["paymentStatus"],
  isTeamCaptain = false,
  paymentMethod: RosterEntry["paymentMethod"] = null,
): RosterEntry {
  return {
    id,
    skateId,
    contactId: contact.id,
    guestSkaterId: null,
    fullName: contact.fullName,
    email: contact.email,
    phone: contact.phone,
    status,
    role: contact.isGoalie ? "goalie" : "skater",
    teamId: sampleTeamId(skateId, team),
    team,
    jerseyColor: team === "light" ? "White" : team === "dark" ? "Dark" : jerseyColor,
    isTeamCaptain,
    paymentMethod,
    paymentStatus,
    confirmToken: `cfm_${id}`,
    emailOptOut: false,
    unsubscribeToken: `unsub_roster_${id}`,
    createdAt: created,
    updatedAt: created,
  };
}

export function sampleGuests(): GuestSkater[] {
  return [
    {
      id: IDS.guestTaylor,
      email: "taylor.quinn@example.com",
      fullName: "Taylor Quinn",
      phone: "+14015550120",
      emailOptOut: false,
      unsubscribeToken: "unsub_taylor_quinn",
      createdAt: created,
    },
    {
      id: IDS.guestJamie,
      email: "jamie.cole@example.com",
      fullName: "Jamie Cole",
      phone: "+15085550121",
      emailOptOut: false,
      unsubscribeToken: "unsub_jamie_cole",
      createdAt: created,
    },
  ];
}

export function sampleJoins(): JoinRequest[] {
  return [
    {
      id: IDS.joinTaylor,
      skateId: IDS.skateSunday,
      guestSkaterId: IDS.guestTaylor,
      fullName: "Taylor Quinn",
      email: "taylor.quinn@example.com",
      phone: "+14015550120",
      paymentMethod: "app",
      teamId: null,
      role: "skater",
      status: "approved",
      seenAt: null,
      viewToken: "taylor-sunday-view",
      createdAt: created,
    },
    {
      id: IDS.joinJamie,
      skateId: IDS.skateSunday,
      guestSkaterId: IDS.guestJamie,
      fullName: "Jamie Cole",
      email: "jamie.cole@example.com",
      phone: "+15085550121",
      paymentMethod: "cash",
      teamId: sampleTeamId(IDS.skateSunday, "light"),
      role: "skater",
      status: "pending",
      seenAt: null,
      viewToken: "jamie-sunday-view",
      createdAt: created,
    },
  ];
}
