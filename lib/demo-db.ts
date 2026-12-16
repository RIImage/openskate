import "server-only";

import fs from "fs";
import path from "path";
import { hashPassword } from "@/lib/password";
import { chargeDecision } from "@/shared/charges";
import type { StoredChatMessage } from "@/shared/chat";
import { priceForRole } from "@/shared/roster";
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
  sampleRinkSessions,
  sampleRinkSources,
  sampleIceSlots,
  sampleRoster,
  sampleSkates,
  sampleTeams,
} from "@/shared/sample";
import type {
  IceSlot,
  Charge,
  ConnectAccount,
  Contact,
  Group,
  GuestSkater,
  JoinRequest,
  NotificationLog,
  Payment,
  PaymentReminder,
  Profile,
  SmsMessage,
  Rink,
  RinkSession,
  RinkSource,
  RosterEntry,
  Skate,
  SkateTeam,
} from "@/shared/types";

export const SEED_VERSION = 12;

export type SmsOptOutRow = {
  phone: string;
  optedOut: boolean;
  optedOutAt: string | null;
  updatedAt: string;
};

export type Credential = { userId: string; passwordHash: string };

export type DemoPasswordReset = {
  userId: string;
  codeHash: string;
  expiresAt: string;
  attempts: number;
  sentAt: string[];
};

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
  charges: Charge[];
  paymentReminders: PaymentReminder[];
  skateMessages: StoredChatMessage[];
  passwordResets: DemoPasswordReset[];
  rinkSessions: RinkSession[];
  rinkSources: RinkSource[];
  iceSlots: IceSlot[];
};

function filePath(): string {
  return path.join(process.cwd(), "data", "demo-db.json");
}

function seedCharges(roster: DemoDb["roster"], skates: DemoDb["skates"], now: Date): Charge[] {
  const charges: Charge[] = [];
  for (const row of roster) {
    const skate = skates.find((item) => item.id === row.skateId);
    if (!skate || row.status !== "in") continue;
    const decision = chargeDecision({
      rosterStatus: row.status,
      paymentStatus: row.paymentStatus,
      paymentMethod: row.paymentMethod,
      priceCents: priceForRole(skate, row.role),
      skateStartsAt: skate.startsAt,
      now,
    });
    if (decision.action !== "upsert" || decision.status !== "unpaid" || decision.amountCents <= 0) continue;
    charges.push({
      id: `chg_${row.id}`,
      captainId: skate.captainId,
      contactId: row.contactId,
      rosterId: row.id,
      skateId: skate.id,
      amountCents: decision.amountCents,
      status: "unpaid",
      paymentMethod: decision.method,
      paidAt: null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }
  return charges;
}

export function createSeed(now = new Date()): DemoDb {
  const skates = sampleSkates(now);
  const roster = sampleRoster(now);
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
    skates,
    teams: sampleTeams(),
    roster,
    guests: sampleGuests(),
    joinRequests: sampleJoins(),
    payments: [],
    connectAccounts: [],
    notifications: [],
    smsOptOuts: [],
    smsMessages: [],
    charges: seedCharges(roster, skates, now),
    paymentReminders: [],
    skateMessages: [],
    passwordResets: [],
    rinkSessions: sampleRinkSessions(now),
    rinkSources: sampleRinkSources(now),
    iceSlots: sampleIceSlots(now),
  };
}

let memory: DemoDb | null = null;
let memoryMtimeMs = -1;

function save(db: DemoDb): void {
  const target = filePath();
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(db));
  memory = db;
  try {
    memoryMtimeMs = fs.statSync(target).mtimeMs;
  } catch {
    memoryMtimeMs = Date.now();
  }
}

export function loadDb(): DemoDb {
  const target = filePath();
  let mtimeMs = -1;
  try {
    mtimeMs = fs.statSync(target).mtimeMs;
  } catch {
    mtimeMs = -1;
  }
  // Route handlers and server actions can each cache this module. Reload when
  // the file changes so a chat post shows up in the next poll.
  if (memory && mtimeMs === memoryMtimeMs) return memory;
  if (mtimeMs >= 0) {
    try {
      const parsed = JSON.parse(fs.readFileSync(target, "utf8")) as DemoDb;
      if (parsed.seedVersion !== SEED_VERSION || !Array.isArray(parsed.charges)) throw new Error("reseed");
      if (!Array.isArray(parsed.skateMessages)) parsed.skateMessages = [];
      if (!Array.isArray(parsed.passwordResets)) parsed.passwordResets = [];
      if (!Array.isArray(parsed.rinkSessions)) parsed.rinkSessions = [];
      if (!Array.isArray(parsed.rinkSources)) parsed.rinkSources = [];
      if (!Array.isArray(parsed.iceSlots)) parsed.iceSlots = [];
      memory = parsed;
      memoryMtimeMs = mtimeMs;
      return memory;
    } catch {
      memory = createSeed();
      try {
        save(memory);
      } catch {
        memoryMtimeMs = -1;
      }
      return memory;
    }
  }
  if (memory) return memory;
  memory = createSeed();
  try {
    save(memory);
  } catch {
    memoryMtimeMs = -1;
  }
  return memory;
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
