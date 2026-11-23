import "server-only";

import fs from "fs";
import path from "path";
import { hashPassword } from "@/lib/password";
import {
  DEMO_ADMIN,
  DEMO_CAPTAIN,
  IDS,
  sampleContacts,
  sampleGroups,
  sampleGuests,
  sampleJoins,
  sampleProfiles,
  sampleRinks,
  sampleRoster,
  sampleSkates,
  sampleTeams,
} from "@/shared/sample";
import type {
  ConnectAccount,
  Contact,
  Group,
  GuestSkater,
  JoinRequest,
  NotificationLog,
  Payment,
  Profile,
  SmsMessage,
  Rink,
  RosterEntry,
  Skate,
  SkateTeam,
} from "@/shared/types";

export const SEED_VERSION = 6;

export type SmsOptOutRow = {
  phone: string;
  optedOut: boolean;
  optedOutAt: string | null;
  updatedAt: string;
};

export type Credential = { userId: string; passwordHash: string };

export type DemoDb = {
  seedVersion: number;
  credentials: Credential[];
  profiles: Profile[];
  rinks: Rink[];
  groups: Group[];
  contacts: Contact[];
  skates: Skate[];
  teams: SkateTeam[];
  roster: RosterEntry[];
  guests: GuestSkater[];
  joinRequests: JoinRequest[];
  payments: Payment[];
  connectAccounts: ConnectAccount[];
  notifications: NotificationLog[];
  smsOptOuts: SmsOptOutRow[];
  smsMessages: SmsMessage[];
};

function filePath(): string {
  return path.join(process.cwd(), "data", "demo-db.json");
}

export function createSeed(now = new Date()): DemoDb {
  return {
    seedVersion: SEED_VERSION,
    credentials: [
      { userId: IDS.admin, passwordHash: hashPassword(DEMO_ADMIN.password) },
      { userId: IDS.captain, passwordHash: hashPassword(DEMO_CAPTAIN.password) },
    ],
    profiles: sampleProfiles(),
    rinks: sampleRinks(),
    groups: sampleGroups(),
    contacts: sampleContacts(),
    skates: sampleSkates(now),
    teams: sampleTeams(),
    roster: sampleRoster(now),
    guests: sampleGuests(),
    joinRequests: sampleJoins(),
    payments: [],
    connectAccounts: [],
    notifications: [],
    smsOptOuts: [],
    smsMessages: [],
  };
}

let memory: DemoDb | null = null;

function save(db: DemoDb): void {
  const target = filePath();
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(db));
}

export function loadDb(): DemoDb {
  if (memory) return memory;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath(), "utf8")) as DemoDb;
    if (parsed.seedVersion !== SEED_VERSION) throw new Error("reseed");
    memory = parsed;
    return memory;
  } catch {
    memory = createSeed();
    try {
      save(memory);
    } catch {
      // Read-only filesystems still get an in-memory demo.
    }
    return memory;
  }
}

export function updateDb<T>(fn: (db: DemoDb) => T): T {
  const db = loadDb();
  const result = fn(db);
  try {
    save(db);
  } catch {
    // Keep the in-memory copy when the disk is read-only.
  }
  return result;
}

export function resetDemoDb(): void {
  memory = createSeed();
  try {
    save(memory);
  } catch {
    memory = createSeed();
  }
}
