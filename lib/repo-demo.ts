import "server-only";

import { loadDb, updateDb, type DemoDb } from "@/lib/demo-db";
import { newId, newToken } from "@/lib/ids";
import { hashPassword, verifyPassword } from "@/lib/password";
import { clearDemoSession, readDemoSession, setDemoSession } from "@/lib/session";
import { haversineMiles, inSouthernNewEngland, matchesSkill, type LatLng } from "@/shared/geo";
import { isEmail, isValidSlug, parsePlayerContact, toE164 } from "@/shared/phone";
import { chargeDecision } from "@/shared/charges";
import { inviteReplyPatch } from "@/shared/sms";
import { parsePaymentMethod, paymentSettled, resolvePaymentInstructions } from "@/shared/payments";
import { applyPaymentPaid, assignmentChanged, assignmentFromTeam, DEFAULT_SKATE_TEAMS, goaliesConfirmed, joinReuse, parsePlayerRole, priceForRole, skateIsListed, skatersConfirmed, spotsRemaining } from "@/shared/roster";
import { addEasternDays, formatWhenShort, isWithinNextDays } from "@/shared/time";
import { manualSessionRows, planScrapeMerge } from "@/shared/rink-sessions";
import { skaterSpotsError } from "@/shared/subs";
import { planIceMerge, type IceSlotWithRink } from "@/shared/ice";
import { countsTowardAllowance } from "@/shared/sms-allowance";
import type {
  ConnectAccount,
  Contact,
  Group,
  GuestSkater,
  JoinRequest,
  Charge,
  NotificationLog,
  Payment,
  Profile,
  SmsMessage,
  Rink,
  RinkSession,
  RosterEntry,
  Skate,
  SkateCard,
  SkateTeam,
} from "@/shared/types";
import {
  RepoError,
  type ConfirmBundle,
  type PendingInvite,
  type CreateCaptainInput,
  type CreateContactInput,
  type CreateRinkInput,
  type CreateSkateInput,
  type JoinBundle,
  type JoinInput,
  type ManualRosterInput,
  type Repo,
  type SkateWithRink,
} from "@/lib/repo-types";

function nowIso(): string {
  return new Date().toISOString();
}

function requireProfile(db: DemoDb, id: string): Profile {
  const profile = db.profiles.find((row) => row.id === id);
  if (!profile) throw new RepoError("That account is gone.");
  return profile;
}

function requireOwnSkate(db: DemoDb, skateId: string, actorId: string): Skate {
  const skate = db.skates.find((row) => row.id === skateId);
  const actor = db.profiles.find((row) => row.id === actorId);
  if (!skate || !actor || (actor.role !== "admin" && skate.captainId !== actorId)) {
    throw new RepoError("That skate is not on your list.");
  }
  return skate;
}

function cardFor(db: DemoDb, skate: Skate, origin: LatLng | null): SkateCard | null {
  const rink = db.rinks.find((row) => row.id === skate.rinkId);
  const captain = db.profiles.find((row) => row.id === skate.captainId);
  if (!rink || !captain) return null;
  const roster = db.roster.filter((row) => row.skateId === skate.id);
  return {
    id: skate.id,
    title: skate.title,
    startsAt: skate.startsAt,
    endsAt: skate.endsAt,
    priceCents: skate.priceCents,
    totalSpots: skate.totalSpots,
    spotsRemaining: spotsRemaining(skate.totalSpots, roster, "skater"),
    goalieSpots: skate.goalieSpots,
    goalieSpotsRemaining: spotsRemaining(skate.goalieSpots, roster, "goalie"),
    goaliePriceCents: skate.goaliePriceCents,
    goaliePriceMode: skate.goaliePriceMode,
    skillLevel: skate.skillLevel,
    notes: skate.notes,
    openToPublic: skate.openToPublic,
    openGoaliesToPublic: skate.openGoaliesToPublic,
    status: skate.status,
    rinkId: rink.id,
    rinkName: rink.name,
    rinkAddress: `${rink.address}, ${rink.city}, ${rink.region}`,
    rinkCity: rink.city,
    rinkRegion: rink.region,
    lat: rink.lat,
    lng: rink.lng,
    captainId: captain.id,
    captainName: captain.fullName,
    distanceMiles: origin ? haversineMiles(origin, rink) : 0,
    kind: skate.kind ?? "pickup",
  };
}

function withRink(db: DemoDb, skate: Skate): SkateWithRink {
  const rink = db.rinks.find((row) => row.id === skate.rinkId);
  if (!rink) throw new RepoError("That rink is missing.");
  const roster = db.roster.filter((row) => row.skateId === skate.id);
  return {
    ...skate,
    rink,
    spotsRemaining: spotsRemaining(skate.totalSpots, roster, "skater"),
    goalieSpotsRemaining: spotsRemaining(skate.goalieSpots, roster, "goalie"),
    inCount: roster.filter((row) => row.status === "in").length,
    pendingCount: roster.filter((row) => row.status === "pending").length,
  };
}

function teamById(db: DemoDb, skateId: string, teamId: string | null): SkateTeam | null {
  if (!teamId) return null;
  const team = db.teams.find((row) => row.id === teamId && row.skateId === skateId);
  if (!team) throw new RepoError("Pick a team from this skate.");
  return team;
}

function applyTeam(row: RosterEntry, team: SkateTeam | null, isTeamCaptain: boolean) {
  const next = assignmentFromTeam(team, isTeamCaptain);
  row.teamId = next.teamId;
  row.team = next.team;
  row.jerseyColor = next.jerseyColor;
  row.isTeamCaptain = next.isTeamCaptain;
}

function confirmCounts(db: DemoDb, skate: Skate) {
  const roster = db.roster.filter((row) => row.skateId === skate.id);
  return {
    goaliesIn: goaliesConfirmed(roster),
    goalieSpots: skate.goalieSpots,
    skatersIn: skatersConfirmed(roster),
    skaterSpots: skate.totalSpots,
  };
}

function rosterFromContact(skateId: string, contact: Contact): RosterEntry {
  const stamp = nowIso();
  return {
    id: newId(),
    skateId,
    contactId: contact.id,
    guestSkaterId: null,
    fullName: contact.fullName,
    email: contact.email,
    phone: contact.phone,
    status: "pending",
    teamId: null,
    team: null,
    jerseyColor: null,
    isTeamCaptain: false,
    role: contact.isGoalie ? "goalie" : "skater",
    paymentMethod: null,
    paymentStatus: "waived",
    confirmToken: newToken(),
    emailOptOut: contact.emailOptOut,
    unsubscribeToken: newToken(),
    createdAt: stamp,
    updatedAt: stamp,
  };
}

function linkRosterContact(db: DemoDb, roster: RosterEntry, captainId: string) {
  if (roster.contactId && db.contacts.some((contact) => contact.id === roster.contactId && contact.captainId === captainId)) return;
  const phone = roster.phone;
  const email = roster.email?.toLowerCase() ?? null;
  const name = roster.fullName.trim().toLowerCase();
  let contact =
    (phone ? db.contacts.find((item) => item.captainId === captainId && item.phone === phone) : undefined) ??
    (email ? db.contacts.find((item) => item.captainId === captainId && item.email === email) : undefined) ??
    (!phone && !email
      ? db.contacts.find((item) => item.captainId === captainId && item.fullName.trim().toLowerCase() === name && !item.phone && !item.email)
      : undefined);
  if (!contact) {
    contact = {
      id: newId(),
      captainId,
      groupId: null,
      fullName: roster.fullName.trim() || "Player",
      email,
      phone,
      isRegular: false,
      isGoalie: roster.role === "goalie",
      emailOptOut: roster.emailOptOut,
      unsubscribeToken: newToken(),
      createdAt: nowIso(),
    };
    db.contacts.push(contact);
  }
  roster.contactId = contact.id;
}

function syncRosterCharge(db: DemoDb, roster: RosterEntry) {
  try {
    db.charges ??= [];
    const skate = db.skates.find((item) => item.id === roster.skateId);
    if (!skate) return;
    linkRosterContact(db, roster, skate.captainId);
    const decision = chargeDecision({
      rosterStatus: roster.status,
      paymentStatus: roster.paymentStatus,
      paymentMethod: roster.paymentMethod,
      priceCents: priceForRole(skate, roster.role),
      skateStartsAt: skate.startsAt,
    });
    const existing = db.charges.find((charge) => charge.rosterId === roster.id);
    const stamp = nowIso();
    if (decision.action === "leave") return;
    if (decision.action === "void") {
      if (existing && existing.status !== "paid") {
        existing.status = "void";
        existing.updatedAt = stamp;
      }
      return;
    }
    if (existing?.status === "paid" && decision.status === "paid") {
      existing.paymentMethod = decision.method ?? existing.paymentMethod;
      existing.contactId = roster.contactId;
      existing.updatedAt = stamp;
      return;
    }
    if (existing) {
      existing.captainId = skate.captainId;
      existing.contactId = roster.contactId;
      existing.amountCents = decision.amountCents;
      existing.status = decision.status;
      existing.paymentMethod = decision.method;
      existing.paidAt = decision.status === "paid" ? existing.paidAt ?? stamp : null;
      existing.updatedAt = stamp;
      return;
    }
    const created: Charge = {
      id: newId(),
      captainId: skate.captainId,
      contactId: roster.contactId,
      rosterId: roster.id,
      skateId: skate.id,
      amountCents: decision.amountCents,
      status: decision.status,
      paymentMethod: decision.method,
      paidAt: decision.status === "paid" ? stamp : null,
      createdAt: stamp,
      updatedAt: stamp,
    };
    db.charges.push(created);
  } catch (error) {
    console.error(error);
  }
}

function applyOpt(db: DemoDb, token: string, optedOut: boolean): { found: boolean; email: string | null } {
  let found = false;
  let email: string | null = null;
  for (const contact of db.contacts) {
    if (contact.unsubscribeToken !== token) continue;
    contact.emailOptOut = optedOut;
    found = true;
    email = contact.email;
    for (const row of db.roster) {
      if (row.contactId === contact.id) row.emailOptOut = optedOut;
    }
  }
  for (const guest of db.guests) {
    if (guest.unsubscribeToken !== token) continue;
    guest.emailOptOut = optedOut;
    found = true;
    email = guest.email;
    for (const row of db.roster) {
      if (row.guestSkaterId === guest.id) row.emailOptOut = optedOut;
    }
  }
  for (const row of db.roster) {
    if (row.unsubscribeToken !== token) continue;
    row.emailOptOut = optedOut;
    found = true;
    email = email ?? row.email;
  }
  for (const profile of db.profiles) {
    if (profile.unsubscribeToken !== token) continue;
    profile.emailOptOut = optedOut;
    found = true;
    email = profile.email;
  }
  return { found, email };
}

export const demoRepo: Repo = {
  async signIn(identifier, password) {
    const db = loadDb();
    const key = identifier.trim().toLowerCase();
    const profile = db.profiles.find(
      (row) => row.email.toLowerCase() === key || row.username?.toLowerCase() === key,
    );
    if (!profile || !profile.active) return null;
    const cred = db.credentials.find((row) => row.userId === profile.id);
    if (!cred || !verifyPassword(password, cred.passwordHash)) return null;
    await setDemoSession(profile.id);
    return profile;
  },

  async signOut() {
    await clearDemoSession();
  },

  async currentProfile() {
    const id = await readDemoSession();
    if (!id) return null;
    const profile = loadDb().profiles.find((row) => row.id === id);
    if (!profile?.active) return null;
    return profile;
  },

  async listCaptains() {
    return loadDb()
      .profiles.filter((row) => row.role === "captain")
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  },

  async staffById(id) {
    const profile = loadDb().profiles.find((row) => row.id === id);
    if (!profile || (profile.role !== "admin" && profile.role !== "captain")) return null;
    return profile;
  },

  async publicPaymentNote(skateId) {
    const db = loadDb();
    const skate = db.skates.find((row) => row.id === skateId);
    if (!skate || skate.status !== "scheduled" || (!skate.openToPublic && !skate.openGoaliesToPublic)) return null;
    const captain = db.profiles.find((row) => row.id === skate.captainId);
    if (!captain?.active) return null;
    return resolvePaymentInstructions(skate.paymentInstructions, captain.paymentInstructions);
  },

  async createCaptain(input: CreateCaptainInput) {
    const fullName = input.fullName.trim();
    const email = input.email.trim().toLowerCase();
    const username = input.username.trim().toLowerCase();
    if (fullName.length < 2) throw new RepoError("Enter the captain's name.");
    if (!isEmail(email)) throw new RepoError("Enter a valid email.");
    if (!isValidSlug(username)) throw new RepoError("Use a short slug: lowercase letters, numbers, and dashes.");
    if (input.password.length < 8) throw new RepoError("Use at least 8 characters for the password.");
    const parsed = parsePlayerContact({ phone: input.phone, requirePhone: true });
    if (!parsed.ok || !parsed.phone) throw new RepoError(parsed.ok ? "Enter a mobile number, like (401) 555-1234." : parsed.error);
    const phone = parsed.phone;
    return updateDb((db) => {
      if (db.profiles.some((row) => row.email.toLowerCase() === email)) {
        throw new RepoError("That email already has an account.");
      }
      if (db.profiles.some((row) => row.username === username)) {
        throw new RepoError("That username is taken.");
      }
      const profile: Profile = {
        id: newId(),
        role: "captain",
        fullName,
        email,
        username,
        inviteToken: newToken(),
        active: true,
        phone,
        emailOptOut: false,
        unsubscribeToken: newToken(),
        paymentInstructions: null,
        createdAt: nowIso(),
      };
      db.profiles.push(profile);
      db.credentials.push({ userId: profile.id, passwordHash: hashPassword(input.password) });
      return profile;
    });
  },

  async resetCaptainPassword(id, password) {
    if (password.length < 8) throw new RepoError("Use at least 8 characters for the password.");
    return updateDb((db) => {
      const profile = requireProfile(db, id);
      if (profile.role !== "captain") throw new RepoError("That account is not a captain.");
      const cred = db.credentials.find((row) => row.userId === id);
      const next = { userId: id, passwordHash: hashPassword(password) };
      if (cred) cred.passwordHash = next.passwordHash;
      else db.credentials.push(next);
      return profile;
    });
  },

  async changeOwnPassword(currentPassword, newPassword) {
    if (newPassword.length < 8) throw new RepoError("Use at least 8 characters for the password.");
    const id = await readDemoSession();
    if (!id) throw new RepoError("Sign in again to change your password.");
    updateDb((db) => {
      const profile = requireProfile(db, id);
      if (profile.role !== "admin" && profile.role !== "captain") {
        throw new RepoError("Sign in again to change your password.");
      }
      const cred = db.credentials.find((row) => row.userId === id);
      if (!cred || !verifyPassword(currentPassword, cred.passwordHash)) {
        throw new RepoError("Current password is incorrect.");
      }
      cred.passwordHash = hashPassword(newPassword);
    });
  },

  async setCaptainActive(id, active) {
    return updateDb((db) => {
      const profile = requireProfile(db, id);
      if (profile.role !== "captain") throw new RepoError("That account is not a captain.");
      profile.active = active;
      return profile;
    });
  },

  async getCaptainBySlug(slug) {
    return loadDb().profiles.find((row) => row.role === "captain" && row.username === slug.toLowerCase()) ?? null;
  },

  async listRinks() {
    return [...loadDb().rinks].sort((a, b) => a.region.localeCompare(b.region) || a.city.localeCompare(b.city) || a.name.localeCompare(b.name));
  },

  async createRink(input: CreateRinkInput) {
    if (!input.name.trim() || !input.address.trim()) throw new RepoError("A rink needs a name and address.");
    if (!Number.isFinite(input.lat) || !Number.isFinite(input.lng)) throw new RepoError("Enter latitude and longitude.");
    return updateDb((db) => {
      const rink: Rink = {
        id: newId(),
        name: input.name.trim(),
        address: input.address.trim(),
        city: input.city.trim(),
        region: input.region.trim().toUpperCase(),
        lat: input.lat,
        lng: input.lng,
        createdBy: input.createdBy,
      };
      db.rinks.push(rink);
      return rink;
    });
  },

  async listGroups(captainId) {
    return loadDb().groups.filter((row) => row.captainId === captainId);
  },

  async createGroup(captainId, name, weeklyReminderEnabled) {
    const trimmed = name.trim();
    if (trimmed.length < 2) throw new RepoError("Name the group.");
    return updateDb((db) => {
      const group: Group = {
        id: newId(),
        captainId,
        name: trimmed,
        weeklyReminderEnabled,
        createdAt: nowIso(),
      };
      db.groups.push(group);
      return group;
    });
  },

  async setGroupReminder(groupId, captainId, enabled) {
    return updateDb((db) => {
      const group = db.groups.find((row) => row.id === groupId && row.captainId === captainId);
      if (!group) throw new RepoError("That group is not yours.");
      group.weeklyReminderEnabled = enabled;
      return group;
    });
  },

  async getGroup(id) {
    return loadDb().groups.find((row) => row.id === id) ?? null;
  },

  async listReminderGroups() {
    return loadDb().groups.filter((row) => row.weeklyReminderEnabled);
  },

  async listContacts(captainId) {
    return loadDb()
      .contacts.filter((row) => row.captainId === captainId)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  },

  async createContact(input: CreateContactInput) {
    const fullName = input.fullName.trim();
    if (fullName.length < 2) throw new RepoError("Enter a name.");
    const parsed = parsePlayerContact({ email: input.email, phone: input.phone, requirePhone: true });
    if (!parsed.ok || !parsed.phone) throw new RepoError(parsed.ok ? "Enter a mobile number, like (401) 555-1234." : parsed.error);
    const { email, phone } = parsed;
    return updateDb((db) => {
      const contact: Contact = {
        id: newId(),
        captainId: input.captainId,
        groupId: input.groupId,
        fullName,
        email,
        phone,
        isRegular: input.isRegular,
        isGoalie: input.isGoalie,
        emailOptOut: false,
        unsubscribeToken: newToken(),
        createdAt: nowIso(),
      };
      db.contacts.push(contact);
      return contact;
    });
  },

  async updateContact(input) {
    const fullName = input.fullName.trim();
    if (fullName.length < 2) throw new RepoError("Enter a name.");
    const parsed = parsePlayerContact({ email: input.email, phone: input.phone, requirePhone: true });
    if (!parsed.ok || !parsed.phone) throw new RepoError(parsed.ok ? "Enter a mobile number, like (401) 555-1234." : parsed.error);
    const { email, phone } = parsed;
    return updateDb((db) => {
      const contact = db.contacts.find((row) => row.id === input.id && row.captainId === input.captainId);
      if (!contact) throw new RepoError("That contact is not yours.");
      contact.fullName = fullName;
      contact.email = email;
      contact.phone = phone;
      contact.isGoalie = input.isGoalie;
      for (const row of db.roster) {
        if (row.contactId !== contact.id) continue;
        row.fullName = fullName;
        row.email = email;
        row.phone = phone;
        row.updatedAt = nowIso();
      }
      return contact;
    });
  },

  async setContactRegular(id, captainId, isRegular) {
    return updateDb((db) => {
      const contact = db.contacts.find((row) => row.id === id && row.captainId === captainId);
      if (!contact) throw new RepoError("That contact is not yours.");
      contact.isRegular = isRegular;
      return contact;
    });
  },

  async setContactGoalie(id, captainId, isGoalie) {
    return updateDb((db) => {
      const contact = db.contacts.find((row) => row.id === id && row.captainId === captainId);
      if (!contact) throw new RepoError("That contact is not yours.");
      contact.isGoalie = isGoalie;
      return contact;
    });
  },

  async listOpenSkates({ origin, miles, skill, region }) {
    const db = loadDb();
    const now = Date.now();
    return db.skates
      .filter((skate) => (skate.openToPublic || skate.openGoaliesToPublic) && skate.status === "scheduled" && new Date(skate.startsAt).getTime() > now)
      .map((skate) => cardFor(db, skate, origin))
      .filter((card): card is SkateCard => {
        if (!card) return false;
        const captain = db.profiles.find((row) => row.id === card.captainId);
        const nearEnough = origin == null || miles == null || card.distanceMiles <= miles;
        return Boolean(
          captain?.active &&
            (captain.role === "captain" || captain.role === "admin") &&
            matchesSkill(card.skillLevel, skill) &&
            inSouthernNewEngland(card.rinkRegion, region) &&
            nearEnough &&
            skateIsListed(card),
        );
      })
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  },

  async getPublicSkate(id, origin) {
    const db = loadDb();
    const skate = db.skates.find((row) => row.id === id);
    if (!skate || skate.status !== "scheduled" || (!skate.openToPublic && !skate.openGoaliesToPublic)) return null;
    if (new Date(skate.startsAt).getTime() <= Date.now()) return null;
    const captain = db.profiles.find((row) => row.id === skate.captainId);
    if (!captain?.active) return null;
    return cardFor(db, skate, origin);
  },

  async listAllSkates() {
    const db = loadDb();
    return db.skates
      .map((skate) => {
        const rink = db.rinks.find((row) => row.id === skate.rinkId);
        const captain = db.profiles.find((row) => row.id === skate.captainId);
        if (!rink || !captain) return null;
        const roster = db.roster.filter((row) => row.skateId === skate.id);
        return {
          ...skate,
          rink,
          spotsRemaining: spotsRemaining(skate.totalSpots, roster, "skater"),
          goalieSpotsRemaining: spotsRemaining(skate.goalieSpots, roster, "goalie"),
          inCount: roster.filter((row) => row.status === "in").length,
          pendingCount: roster.filter((row) => row.status === "pending").length,
          captainName: captain.fullName,
        };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  },

  async updateSkate(id, actorId, input) {
    if (input.title.trim().length < 2) throw new RepoError("Name the skate.");
    if (!Number.isInteger(input.goalieSpots) || input.goalieSpots < 0 || input.goalieSpots > 4) {
      throw new RepoError("Goalie spots should be between 0 and 4.");
    }
    return updateDb((db) => {
      const skate = requireOwnSkate(db, id, actorId);
      const spotsError = skaterSpotsError(skate.kind ?? "pickup", input.totalSpots);
      if (spotsError) throw new RepoError(spotsError);
      if (!db.rinks.some((rink) => rink.id === input.rinkId)) throw new RepoError("Pick a rink.");
      skate.title = input.title.trim();
      skate.startsAt = input.startsAt;
      skate.endsAt = input.endsAt;
      skate.rinkId = input.rinkId;
      skate.groupId = input.groupId;
      skate.priceCents = input.priceCents;
      skate.totalSpots = input.totalSpots;
      skate.goalieSpots = input.goalieSpots;
      skate.goaliePriceCents = input.goaliePriceMode === "custom" ? input.goaliePriceCents : 0;
      skate.goaliePriceMode = input.goaliePriceMode;
      skate.skillLevel = input.skillLevel;
      skate.notes = input.notes?.trim() || null;
      skate.paymentInstructions = input.paymentInstructions?.trim() || null;
      skate.openToPublic = input.openToPublic;
      skate.openGoaliesToPublic = input.openGoaliesToPublic;
      return skate;
    });
  },

  async deleteSkate(id, actorId) {
    updateDb((db) => {
      requireOwnSkate(db, id, actorId);
      db.skates = db.skates.filter((row) => row.id !== id);
      db.teams = db.teams.filter((row) => row.skateId !== id);
      db.roster = db.roster.filter((row) => row.skateId !== id);
      db.joinRequests = db.joinRequests.filter((row) => row.skateId !== id);
      db.charges = (db.charges ?? []).filter((row) => row.skateId !== id);
      db.payments = db.payments.filter((row) => row.skateId !== id);
    });
  },

  async updateAccountNameEmail(id, input) {
    const fullName = input.fullName.trim();
    const email = input.email.trim().toLowerCase();
    if (fullName.length < 2) throw new RepoError("Enter a name.");
    if (!isEmail(email)) throw new RepoError("Enter a valid email.");
    return updateDb((db) => {
      const profile = db.profiles.find((row) => row.id === id);
      if (!profile || (profile.role !== "admin" && profile.role !== "captain")) {
        throw new RepoError("That account is not on this list.");
      }
      const clash = db.profiles.find((row) => row.id !== id && row.email.toLowerCase() === email);
      if (clash) {
        throw new RepoError(`That email is already used by ${clash.fullName}. No new account was created.`);
      }
      profile.fullName = fullName;
      profile.email = email;
      return profile;
    });
  },

  async listCaptainSkates(captainId) {
    const db = loadDb();
    return db.skates
      .filter((row) => row.captainId === captainId)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .map((skate) => withRink(db, skate));
  },

  async getSkate(id) {
    return loadDb().skates.find((row) => row.id === id) ?? null;
  },

  async getRink(id) {
    return loadDb().rinks.find((row) => row.id === id) ?? null;
  },

  async createSkate(input: CreateSkateInput) {
    if (input.title.trim().length < 2) throw new RepoError("Name the skate.");
    if (input.totalSpots < 2 || input.totalSpots > 40) throw new RepoError("Spots should be between 2 and 40.");
    if (!Number.isInteger(input.goalieSpots) || input.goalieSpots < 0 || input.goalieSpots > 4) {
      throw new RepoError("Goalie spots should be between 0 and 4.");
    }
    if (!Number.isInteger(input.goaliePriceCents) || input.goaliePriceCents < 0) {
      throw new RepoError("Enter a goalie price, or 0 if goalies skate free.");
    }
    return updateDb((db) => {
      if (!db.rinks.some((row) => row.id === input.rinkId)) throw new RepoError("Pick a rink.");
      const skate: Skate = {
        id: newId(),
        captainId: input.captainId,
        groupId: input.groupId,
        rinkId: input.rinkId,
        title: input.title.trim(),
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        priceCents: input.priceCents,
        totalSpots: input.totalSpots,
        goalieSpots: input.goalieSpots,
        goaliePriceCents: input.goaliePriceMode === "custom" ? input.goaliePriceCents : 0,
        goaliePriceMode: input.goaliePriceMode,
        skillLevel: input.skillLevel,
        notes: input.notes?.trim() || null,
        paymentInstructions: null,
        openToPublic: input.openToPublic,
        openGoaliesToPublic: input.openGoaliesToPublic,
        status: "scheduled",
        kind: "pickup",
        createdAt: nowIso(),
      };
      db.skates.push(skate);
      DEFAULT_SKATE_TEAMS.forEach((team, index) => {
        db.teams.push({
          id: newId(),
          skateId: skate.id,
          name: team.name,
          jerseyColor: team.jerseyColor,
          sortOrder: index,
        });
      });
      if (input.addRegulars && input.groupId) {
        const regulars = db.contacts.filter(
          (row) => row.groupId === input.groupId && row.captainId === input.captainId && row.isRegular,
        );
        for (const contact of regulars) db.roster.push(rosterFromContact(skate.id, contact));
      }
      return skate;
    });
  },

  async copySkateNextWeek(id, actorId) {
    return updateDb((db) => {
      const source = requireOwnSkate(db, id, actorId);
      const stamp = nowIso();
      const skate: Skate = {
        id: newId(),
        captainId: source.captainId,
        groupId: source.groupId,
        rinkId: source.rinkId,
        title: source.title,
        startsAt: addEasternDays(source.startsAt, 7),
        endsAt: source.endsAt ? addEasternDays(source.endsAt, 7) : null,
        priceCents: source.priceCents,
        totalSpots: source.totalSpots,
        goalieSpots: source.goalieSpots,
        goaliePriceCents: source.goaliePriceCents,
        goaliePriceMode: source.goaliePriceMode,
        skillLevel: source.skillLevel,
        notes: source.notes,
        paymentInstructions: source.paymentInstructions,
        openToPublic: source.openToPublic,
        openGoaliesToPublic: source.openGoaliesToPublic,
        status: "scheduled",
        kind: source.kind ?? "pickup",
        createdAt: stamp,
      };
      db.skates.push(skate);
      const teams = db.teams
        .filter((team) => team.skateId === source.id)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
      for (const team of teams) {
        db.teams.push({
          id: newId(),
          skateId: skate.id,
          name: team.name,
          jerseyColor: team.jerseyColor,
          sortOrder: team.sortOrder,
        });
      }
      for (const row of db.roster.filter((entry) => entry.skateId === source.id)) {
        const price = priceForRole(skate, row.role);
        db.roster.push({
          id: newId(),
          skateId: skate.id,
          contactId: row.contactId,
          guestSkaterId: row.guestSkaterId,
          fullName: row.fullName,
          email: row.email,
          phone: row.phone,
          status: "pending",
          role: row.role,
          teamId: null,
          team: null,
          jerseyColor: null,
          isTeamCaptain: false,
          paymentMethod: null,
          paymentStatus: row.paymentStatus === "season" ? "season" : price <= 0 ? "waived" : "unpaid",
          confirmToken: newToken(),
          emailOptOut: row.emailOptOut,
          unsubscribeToken: newToken(),
          createdAt: stamp,
          updatedAt: stamp,
        });
      }
      return skate;
    });
  },

  async setSkatePublic(id, captainId, open) {
    updateDb((db) => {
      requireOwnSkate(db, id, captainId).openToPublic = open;
    });
  },

  async setOpenGoalies(id, captainId, open) {
    updateDb((db) => {
      requireOwnSkate(db, id, captainId).openGoaliesToPublic = open;
    });
  },

  async setSkateGoalies(id, captainId, goalieSpots, goaliePriceCents, goaliePriceMode) {
    if (!Number.isInteger(goalieSpots) || goalieSpots < 0 || goalieSpots > 4) {
      throw new RepoError("Goalie spots should be between 0 and 4.");
    }
    if (!Number.isInteger(goaliePriceCents) || goaliePriceCents < 0) {
      throw new RepoError("Enter a goalie price, or 0 if goalies skate free.");
    }
    updateDb((db) => {
      const skate = requireOwnSkate(db, id, captainId);
      skate.goalieSpots = goalieSpots;
      skate.goaliePriceCents = goaliePriceMode === "custom" ? goaliePriceCents : 0;
      skate.goaliePriceMode = goaliePriceMode;
    });
  },

  async setSkateStatus(id, captainId, status) {
    updateDb((db) => {
      requireOwnSkate(db, id, captainId).status = status;
    });
  },

  async listRoster(skateId) {
    return loadDb()
      .roster.filter((row) => row.skateId === skateId)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  },

  async listTeams(skateId) {
    return loadDb()
      .teams.filter((row) => row.skateId === skateId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  },

  async addSkateTeam(skateId, captainId, name, jerseyColor) {
    const trimmedName = name.trim();
    const trimmedColor = jerseyColor.trim();
    if (trimmedName.length < 1 || trimmedName.length > 40) throw new RepoError("Team name should be 1–40 characters.");
    if (trimmedColor.length < 1 || trimmedColor.length > 40) throw new RepoError("Jersey color should be 1–40 characters.");
    return updateDb((db) => {
      requireOwnSkate(db, skateId, captainId);
      if (db.teams.some((row) => row.skateId === skateId && row.name.toLowerCase() === trimmedName.toLowerCase())) {
        throw new RepoError("That team is already on this skate.");
      }
      const team: SkateTeam = {
        id: newId(),
        skateId,
        name: trimmedName,
        jerseyColor: trimmedColor,
        sortOrder: db.teams.filter((row) => row.skateId === skateId).length,
      };
      db.teams.push(team);
      return team;
    });
  },

  async renameSkateTeam(skateId, captainId, teamId, name, jerseyColor) {
    const trimmedName = name.trim();
    const trimmedColor = jerseyColor.trim();
    if (trimmedName.length < 1 || trimmedName.length > 40) throw new RepoError("Team name should be 1–40 characters.");
    if (trimmedColor.length < 1 || trimmedColor.length > 40) throw new RepoError("Jersey color should be 1–40 characters.");
    return updateDb((db) => {
      requireOwnSkate(db, skateId, captainId);
      const team = db.teams.find((row) => row.id === teamId && row.skateId === skateId);
      if (!team) throw new RepoError("That team is not on this skate.");
      const clash = db.teams.some(
        (row) => row.skateId === skateId && row.id !== teamId && row.name.toLowerCase() === trimmedName.toLowerCase(),
      );
      if (clash) throw new RepoError("That team is already on this skate.");
      team.name = trimmedName;
      team.jerseyColor = trimmedColor;
      for (const row of db.roster) {
        if (row.teamId !== team.id) continue;
        applyTeam(row, team, row.isTeamCaptain);
      }
      return team;
    });
  },

  async removeSkateTeam(skateId, captainId, teamId) {
    updateDb((db) => {
      requireOwnSkate(db, skateId, captainId);
      const team = db.teams.find((row) => row.id === teamId && row.skateId === skateId);
      if (!team) throw new RepoError("That team is not on this skate.");
      db.teams = db.teams.filter((row) => row.id !== teamId);
      for (const row of db.roster) {
        if (row.teamId !== teamId) continue;
        applyTeam(row, null, false);
        row.updatedAt = nowIso();
      }
      for (const request of db.joinRequests) {
        if (request.teamId === teamId) request.teamId = null;
      }
    });
  },

  async addContactToRoster(skateId, captainId, contactId) {
    return updateDb((db) => {
      const skate = requireOwnSkate(db, skateId, captainId);
      const contact = db.contacts.find((row) => row.id === contactId && row.captainId === skate.captainId);
      if (!contact) throw new RepoError("That contact is not yours.");
      if (db.roster.some((row) => row.skateId === skateId && row.contactId === contactId)) {
        throw new RepoError(`${contact.fullName} is already on this skate.`);
      }
      const row = rosterFromContact(skateId, contact);
      db.roster.push(row);
      syncRosterCharge(db, row);
      return row;
    });
  },

  async addManualRoster(skateId, captainId, input: ManualRosterInput) {
    const fullName = input.fullName.trim();
    if (fullName.length < 2) throw new RepoError("Enter a name.");
    const parsed = parsePlayerContact({ email: input.email, phone: input.phone, requirePhone: true });
    if (!parsed.ok || !parsed.phone) throw new RepoError(parsed.ok ? "Enter a mobile number, like (401) 555-1234." : parsed.error);
    const { email, phone } = parsed;
    return updateDb((db) => {
      requireOwnSkate(db, skateId, captainId);
      const stamp = nowIso();
      const row: RosterEntry = {
        id: newId(),
        skateId,
        contactId: null,
        guestSkaterId: null,
        fullName,
        email,
        phone,
        status: "pending",
        role: input.role,
        teamId: null,
        team: null,
        jerseyColor: null,
        isTeamCaptain: false,
        paymentMethod: null,
        paymentStatus: "waived",
        confirmToken: newToken(),
        emailOptOut: false,
        unsubscribeToken: newToken(),
        createdAt: stamp,
        updatedAt: stamp,
      };
      db.roster.push(row);
      syncRosterCharge(db, row);
      return row;
    });
  },

  async setRosterStatus(id, captainId, status) {
    return updateDb((db) => {
      const row = db.roster.find((entry) => entry.id === id);
      if (!row) throw new RepoError("That player is not on the roster.");
      requireOwnSkate(db, row.skateId, captainId);
      row.status = status;
      row.updatedAt = nowIso();
      syncRosterCharge(db, row);
      return row;
    });
  },

  async setRosterRole(id, captainId, role) {
    return updateDb((db) => {
      const row = db.roster.find((entry) => entry.id === id);
      if (!row) throw new RepoError("That player is not on the roster.");
      const skate = requireOwnSkate(db, row.skateId, captainId);
      row.role = role;
      if (role === "goalie" && priceForRole(skate, "goalie") === 0 && row.status !== "out") {
        row.paymentStatus = "waived";
        row.paymentMethod = null;
      }
      row.updatedAt = nowIso();
      syncRosterCharge(db, row);
      return row;
    });
  },

  async setRosterStatusByToken(token, status, paymentMethod) {
    return updateDb((db) => {
      const row = db.roster.find((entry) => entry.confirmToken === token);
      if (!row) throw new RepoError("This confirm link is not valid.");
      const skate = db.skates.find((entry) => entry.id === row.skateId);
      if (!skate || skate.status === "cancelled") throw new RepoError("This skate was cancelled.");
      const price = priceForRole(skate, parsePlayerRole(row.role));
      if (status === "in" && price > 0 && row.paymentStatus !== "season" && paymentMethod !== "cash" && paymentMethod !== "app") {
        throw new RepoError("Choose cash or Venmo before you confirm in.");
      }
      row.status = status;
      if (status === "in" && price === 0) {
        row.paymentStatus = "waived";
        row.paymentMethod = null;
      } else if (status === "in" && paymentMethod) {
        row.paymentMethod = paymentMethod;
        if (row.paymentStatus === "waived") row.paymentStatus = "unpaid";
      }
      row.updatedAt = nowIso();
      syncRosterCharge(db, row);
      return row;
    });
  },

  async setRosterPayment(id, captainId, status) {
    return updateDb((db) => {
      const row = db.roster.find((entry) => entry.id === id);
      if (!row) throw new RepoError("That player is not on the roster.");
      requireOwnSkate(db, row.skateId, captainId);
      row.paymentStatus = status;
      row.updatedAt = nowIso();
      syncRosterCharge(db, row);
      return row;
    });
  },

  async setPaymentInstructions(captainId, text) {
    return updateDb((db) => {
      const profile = db.profiles.find((row) => row.id === captainId && (row.role === "captain" || row.role === "admin"));
      if (!profile) throw new RepoError("Captain account not found.");
      profile.paymentInstructions = text.trim() || null;
      return profile;
    });
  },

  async setCaptainPhone(captainId, phone) {
    const parsed = parsePlayerContact({ phone, requirePhone: true });
    if (!parsed.ok || !parsed.phone) throw new RepoError(parsed.ok ? "Enter a mobile number, like (401) 555-1234." : parsed.error);
    const next = parsed.phone;
    return updateDb((db) => {
      const profile = requireProfile(db, captainId);
      profile.phone = next;
      return profile;
    });
  },

  async setSkatePaymentInstructions(skateId, captainId, text) {
    return updateDb((db) => {
      const skate = requireOwnSkate(db, skateId, captainId);
      skate.paymentInstructions = text.trim() || null;
      return skate;
    });
  },

  async setRosterAssignment(id, captainId, teamId, isTeamCaptain) {
    return updateDb((db) => {
      const row = db.roster.find((entry) => entry.id === id);
      if (!row) throw new RepoError("That player is not on the roster.");
      requireOwnSkate(db, row.skateId, captainId);
      const team = teamById(db, row.skateId, teamId);
      const next = assignmentFromTeam(team, Boolean(team) && isTeamCaptain);
      const changed = assignmentChanged(row, next);
      let displaced: RosterEntry | null = null;
      if (next.isTeamCaptain && next.teamId) {
        for (const other of db.roster) {
          if (other.id === row.id || other.skateId !== row.skateId || other.teamId !== next.teamId || !other.isTeamCaptain) continue;
          other.isTeamCaptain = false;
          other.updatedAt = nowIso();
          displaced = other;
        }
      }
      applyTeam(row, team, next.isTeamCaptain);
      row.updatedAt = nowIso();
      return { entry: row, changed, displaced };
    });
  },

  async getConfirmBundle(token): Promise<ConfirmBundle | null> {
    const db = loadDb();
    const entry = db.roster.find((row) => row.confirmToken === token);
    if (!entry) return null;
    const skate = db.skates.find((row) => row.id === entry.skateId);
    const rink = skate ? db.rinks.find((row) => row.id === skate.rinkId) : undefined;
    const captain = skate ? db.profiles.find((row) => row.id === skate.captainId) : undefined;
    if (!skate || !rink || !captain) return null;
    const team = entry.teamId ? (db.teams.find((row) => row.id === entry.teamId) ?? null) : null;
    return {
      entry,
      skate,
      rink,
      captainName: captain.fullName,
      paymentInstructions: resolvePaymentInstructions(skate.paymentInstructions, captain.paymentInstructions),
      team,
      counts: confirmCounts(db, skate),
    };
  },

  async createJoinRequest(input: JoinInput) {
    const fullName = input.fullName.trim();
    if (fullName.length < 2) throw new RepoError("Enter your name.");
    const parsed = parsePlayerContact({ email: input.email, phone: input.phone, requirePhone: true });
    if (!parsed.ok || !parsed.phone) throw new RepoError(parsed.ok ? "Enter a mobile number, like (401) 555-1234." : parsed.error);
    const { email, phone } = parsed;
    const role = parsePlayerRole(input.role);
    return updateDb((db) => {
      const skate = db.skates.find((row) => row.id === input.skateId);
      const captain = skate ? db.profiles.find((row) => row.id === skate.captainId) : undefined;
      if (!skate || skate.status !== "scheduled" || !captain?.active) {
        throw new RepoError("That skate is not open.");
      }
      if (role === "goalie" && !skate.openGoaliesToPublic) throw new RepoError("Goalie spots are not on the marketplace.");
      if (role === "skater" && !skate.openToPublic) throw new RepoError("Skater spots are not on the marketplace.");
      if (new Date(skate.startsAt).getTime() <= Date.now()) throw new RepoError("That skate already started.");
      const existing =
        db.joinRequests.find((row) => row.skateId === skate.id && row.phone === phone) ??
        (email ? db.joinRequests.find((row) => row.skateId === skate.id && row.email === email) : undefined);
      const teamId = null;
      if (role === "goalie" && skate.goalieSpots <= 0) throw new RepoError("This skate isn't taking goalies.");
      const price = priceForRole(skate, role);
      const paymentMethod = price > 0 ? parsePaymentMethod(input.paymentMethod) : null;
      if (price > 0 && !paymentMethod) throw new RepoError("Choose cash or Venmo.");
      if (existing) {
        const reuse = joinReuse(existing.status);
        if (reuse === "keep") return { request: existing, created: false };
        if (reuse === "reopen") {
          const roster = db.roster.filter((row) => row.skateId === skate.id);
          const cap = role === "goalie" ? skate.goalieSpots : skate.totalSpots;
          if (spotsRemaining(cap, roster, role) <= 0) {
            throw new RepoError(role === "goalie" ? "No goalie spots left." : "No skater spots left.");
          }
        }
        existing.fullName = fullName;
        existing.email = email;
        existing.phone = phone;
        existing.paymentMethod = paymentMethod;
        existing.teamId = teamId;
        existing.role = role;
        existing.seenAt = null;
        if (reuse === "reopen") {
          existing.status = "pending";
          return { request: existing, created: true };
        }
        return { request: existing, created: false };
      }
      const roster = db.roster.filter((row) => row.skateId === skate.id);
      const cap = role === "goalie" ? skate.goalieSpots : skate.totalSpots;
      if (spotsRemaining(cap, roster, role) <= 0) {
        throw new RepoError(role === "goalie" ? "No goalie spots left." : "No skater spots left.");
      }
      let guest = db.guests.find((row) => row.phone === phone) ?? (email ? db.guests.find((row) => row.email === email) : undefined);
      if (!guest) {
        guest = {
          id: newId(),
          email,
          fullName,
          phone,
          emailOptOut: false,
          unsubscribeToken: newToken(),
          createdAt: nowIso(),
        } satisfies GuestSkater;
        db.guests.push(guest);
      } else {
        guest.fullName = fullName;
        guest.phone = phone;
        if (!guest.email && email) guest.email = email;
      }
      const request: JoinRequest = {
        id: newId(),
        skateId: skate.id,
        guestSkaterId: guest.id,
        fullName,
        email,
        phone,
        paymentMethod,
        teamId,
        role,
        status: "pending",
        seenAt: null,
        viewToken: newToken(),
        createdAt: nowIso(),
      };
      db.joinRequests.push(request);
      return { request, created: true };
    });
  },

  async listJoinRequests(captainId) {
    const db = loadDb();
    const actor = db.profiles.find((row) => row.id === captainId);
    const skateIds = new Set(
      db.skates.filter((row) => actor?.role === "admin" || row.captainId === captainId).map((row) => row.id),
    );
    return db.joinRequests
      .filter((row) => skateIds.has(row.skateId))
      .map((row) => ({
        ...row,
        skateTitle: db.skates.find((skate) => skate.id === row.skateId)?.title ?? "Skate",
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async getJoinBundle(token): Promise<JoinBundle | null> {
    const db = loadDb();
    const request = db.joinRequests.find((row) => row.viewToken === token);
    if (!request) return null;
    const skate = db.skates.find((row) => row.id === request.skateId);
    const rink = skate ? db.rinks.find((row) => row.id === skate.rinkId) : undefined;
    const captain = skate ? db.profiles.find((row) => row.id === skate.captainId) : undefined;
    if (!skate || !rink || !captain) return null;
    const roster =
      db.roster.find((row) => row.guestSkaterId === request.guestSkaterId && row.skateId === skate.id) ?? null;
    const payment = roster
      ? (db.payments.find((row) => row.rosterId === roster.id && row.status !== "failed") ?? null)
      : null;
    return {
      request,
      skate,
      rink,
      roster,
      payment,
      captainName: captain.fullName,
      paymentInstructions: resolvePaymentInstructions(skate.paymentInstructions, captain.paymentInstructions),
      team: (request.teamId ? db.teams.find((row) => row.id === request.teamId) : null) ?? (roster?.teamId ? db.teams.find((row) => row.id === roster.teamId) : null) ?? null,
    };
  },

  async markRequestsSeen(captainId) {
    updateDb((db) => {
      const actor = db.profiles.find((row) => row.id === captainId);
      const skateIds = new Set(
        db.skates.filter((row) => actor?.role === "admin" || row.captainId === captainId).map((row) => row.id),
      );
      const stamp = nowIso();
      for (const request of db.joinRequests) {
        if (request.status === "pending" && !request.seenAt && skateIds.has(request.skateId)) request.seenAt = stamp;
      }
    });
  },

  async setJoinStatus(id, captainId, status, teamId, asRole) {
    return updateDb((db) => {
      const request = db.joinRequests.find((row) => row.id === id);
      if (!request) throw new RepoError("That request is gone.");
      const skate = requireOwnSkate(db, request.skateId, captainId);
      if (status === "approved" && asRole) request.role = asRole;
      if (status === "declined") {
        request.status = "declined";
        return { request, roster: null };
      }
      const existing =
        db.roster.find((row) => row.skateId === skate.id && row.guestSkaterId === request.guestSkaterId) ?? null;
      const chosenId = teamId || request.teamId;
      const team = teamById(db, skate.id, chosenId);
      if (existing) {
        request.status = "approved";
        request.teamId = team?.id ?? null;
        const role = parsePlayerRole(request.role);
        existing.role = role;
        if (priceForRole(skate, role) === 0) {
          existing.status = "in";
          existing.paymentStatus = "waived";
          existing.paymentMethod = null;
        } else if (!existing.paymentMethod && request.paymentMethod) {
          existing.paymentMethod = request.paymentMethod;
        }
        if (team) applyTeam(existing, team, existing.isTeamCaptain && existing.teamId === team.id);
        existing.updatedAt = nowIso();
        syncRosterCharge(db, existing);
        return { request, roster: existing };
      }
      const taken = db.roster.filter((row) => row.skateId === skate.id);
      const role = parsePlayerRole(request.role);
      const cap = role === "goalie" ? skate.goalieSpots : skate.totalSpots;
      if (role === "goalie" && skate.goalieSpots <= 0) throw new RepoError("This skate isn't taking goalies.");
      if (spotsRemaining(cap, taken, role) <= 0) {
        throw new RepoError(role === "goalie" ? "No goalie spots left to approve." : "No spots left to approve.");
      }
      const guest = db.guests.find((row) => row.id === request.guestSkaterId);
      const stamp = nowIso();
      const free = priceForRole(skate, role) === 0;
      const roster: RosterEntry = {
        id: newId(),
        skateId: skate.id,
        contactId: null,
        guestSkaterId: request.guestSkaterId,
        fullName: request.fullName,
        email: request.email,
        phone: request.phone,
        status: free ? "in" : "pending",
        role,
        teamId: null,
        team: null,
        jerseyColor: null,
        isTeamCaptain: false,
        paymentMethod: free ? null : request.paymentMethod,
        paymentStatus: free ? "waived" : "unpaid",
        confirmToken: newToken(),
        emailOptOut: guest?.emailOptOut ?? false,
        unsubscribeToken: newToken(),
        createdAt: stamp,
        updatedAt: stamp,
      };
      applyTeam(roster, team, false);
      db.roster.push(roster);
      request.status = "approved";
      request.teamId = team?.id ?? null;
      syncRosterCharge(db, roster);
      return { request, roster };
    });
  },

  async getConnect(captainId) {
    return loadDb().connectAccounts.find((row) => row.captainId === captainId) ?? null;
  },

  async saveConnect(input) {
    return updateDb((db) => {
      const existing = db.connectAccounts.find((row) => row.captainId === input.captainId);
      const stamp = nowIso();
      if (existing) {
        Object.assign(existing, input, { updatedAt: stamp });
        return existing;
      }
      const row: ConnectAccount = { ...input, id: newId(), createdAt: stamp, updatedAt: stamp };
      db.connectAccounts.push(row);
      return row;
    });
  },

  async updateConnectFlags(stripeAccountId, flags) {
    updateDb((db) => {
      const row = db.connectAccounts.find((account) => account.stripeAccountId === stripeAccountId);
      if (!row) return;
      row.chargesEnabled = flags.chargesEnabled;
      row.payoutsEnabled = flags.payoutsEnabled;
      row.detailsSubmitted = flags.detailsSubmitted;
      row.updatedAt = nowIso();
    });
  },

  async createPayment(input) {
    return updateDb((db) => {
      const existing = db.payments.find((row) => row.rosterId === input.rosterId && row.status === "pending");
      if (existing) return existing;
      const payment: Payment = {
        id: newId(),
        skateId: input.skateId,
        rosterId: input.rosterId,
        joinRequestId: input.joinRequestId,
        guestSkaterId: input.guestSkaterId,
        stripeCheckoutSessionId: null,
        stripePaymentIntentId: null,
        amountCents: input.amountCents,
        applicationFeeCents: input.applicationFeeCents,
        currency: "usd",
        status: "pending",
        captainStripeAccountId: input.captainStripeAccountId,
        createdAt: nowIso(),
      };
      db.payments.push(payment);
      const roster = db.roster.find((row) => row.id === input.rosterId);
      if (roster) roster.paymentStatus = "pending";
      return payment;
    });
  },

  async attachCheckout(paymentId, sessionId) {
    updateDb((db) => {
      const payment = db.payments.find((row) => row.id === paymentId);
      if (payment) payment.stripeCheckoutSessionId = sessionId;
    });
  },

  async getPayment(id) {
    return loadDb().payments.find((row) => row.id === id) ?? null;
  },

  async markPaymentPaid(id, stripe) {
    return updateDb((db) => {
      const payment = db.payments.find((row) => row.id === id);
      if (!payment) return null;
      if (payment.status === "paid") return payment;
      payment.status = "paid";
      if (stripe?.paymentIntentId) payment.stripePaymentIntentId = stripe.paymentIntentId;
      const roster = db.roster.find((row) => row.id === payment.rosterId);
      if (roster) {
        Object.assign(roster, applyPaymentPaid(roster), { updatedAt: nowIso() });
        syncRosterCharge(db, roster);
      }
      return payment;
    });
  },

  async markPaymentPaidBySession(sessionId, paymentIntentId) {
    const payment = loadDb().payments.find((row) => row.stripeCheckoutSessionId === sessionId);
    if (!payment) return null;
    return this.markPaymentPaid(payment.id, { paymentIntentId });
  },

  async logNotification(entry) {
    return updateDb((db) => {
      const row: NotificationLog = { ...entry, id: newId(), createdAt: nowIso() };
      db.notifications.unshift(row);
      return row;
    });
  },

  async countCaptainSms(captainId, sinceIso) {
    const since = Date.parse(sinceIso);
    return loadDb().notifications.filter(
      (row) =>
        row.channel === "sms" &&
        (row.status === "sent" || row.status === "mock_sent") &&
        countsTowardAllowance(row.template) &&
        row.metadata?.captainId === captainId &&
        Date.parse(row.createdAt) >= since,
    ).length;
  },

  async listNotifications(filter) {
    const rows = loadDb().notifications.filter((row) => (filter?.skateId ? row.skateId === filter.skateId : true));
    return rows.slice(0, filter?.limit ?? 40);
  },

  async hasWeeklyReminder(groupId, recipient, weekKey) {
    return loadDb().notifications.some(
      (row) =>
        row.template === "weekly_reminder" &&
        row.groupId === groupId &&
        row.recipient === recipient &&
        row.metadata?.weekKey === weekKey &&
        (row.status === "sent" || row.status === "mock_sent"),
    );
  },

  async unsubscribe(token, optedOut) {
    return updateDb((db) => applyOpt(db, token, optedOut));
  },

  async listGroupRegulars(groupId) {
    return loadDb().contacts.filter((row) => row.groupId === groupId && row.isRegular);
  },

  async listGroupSkatesUpcoming(groupId, withinDays) {
    const db = loadDb();
    const now = new Date();
    return db.skates
      .filter(
        (skate) =>
          skate.groupId === groupId &&
          skate.status === "scheduled" &&
          isWithinNextDays(skate.startsAt, withinDays, now),
      )
      .map((skate) => {
        const rink = db.rinks.find((row) => row.id === skate.rinkId)!;
        return { ...skate, rink };
      });
  },

  async findRosterForContact(skateId, contactId) {
    return loadDb().roster.find((row) => row.skateId === skateId && row.contactId === contactId) ?? null;
  },

  async getContact(id) {
    return loadDb().contacts.find((row) => row.id === id) ?? null;
  },

  async getGuest(id) {
    return loadDb().guests.find((row) => row.id === id) ?? null;
  },

  async isSmsOptedOut(phone) {
    const normalized = toE164(phone) ?? phone;
    return loadDb().smsOptOuts.some((row) => row.phone === normalized && row.optedOut);
  },

  async setSmsOptOut(phone, optedOut) {
    const normalized = toE164(phone);
    if (!normalized) throw new RepoError("That phone number is not valid.");
    updateDb((db) => {
      const row = db.smsOptOuts.find((item) => item.phone === normalized);
      const stamp = nowIso();
      if (row) {
        row.optedOut = optedOut;
        row.optedOutAt = optedOut ? stamp : null;
        row.updatedAt = stamp;
        return;
      }
      db.smsOptOuts.push({ phone: normalized, optedOut, optedOutAt: optedOut ? stamp : null, updatedAt: stamp });
    });
  },

  async logSms(entry) {
    return updateDb((db) => {
      if (entry.twilioSid) {
        const existing = db.smsMessages.find((row) => row.twilioSid === entry.twilioSid);
        if (existing) return { message: existing, duplicate: true };
      }
      const message: SmsMessage = { ...entry, id: newId(), createdAt: nowIso() };
      db.smsMessages.unshift(message);
      return { message, duplicate: false };
    });
  },

  async updateSmsStatus(twilioSid, status, error) {
    updateDb((db) => {
      const row = db.smsMessages.find((item) => item.twilioSid === twilioSid);
      if (!row) return;
      row.status = status;
      row.error = error;
    });
  },

  async latestSmsByRoster(skateId) {
    const latest = new Map<string, SmsMessage>();
    for (const row of loadDb().smsMessages) {
      if (row.skateId !== skateId || row.direction !== "outbound" || !row.rosterId) continue;
      const current = latest.get(row.rosterId);
      if (!current || row.createdAt > current.createdAt) latest.set(row.rosterId, row);
    }
    return [...latest.values()].map((row) => ({
      rosterId: row.rosterId as string,
      status: row.status,
      error: row.error,
    }));
  },

  async optedOutPhones(phones) {
    const wanted = new Set(phones);
    return loadDb()
      .smsOptOuts.filter((row) => row.optedOut && wanted.has(row.phone))
      .map((row) => row.phone);
  },

  async latestSmsTo(phone) {
    const normalized = toE164(phone) ?? phone;
    return loadDb().smsMessages.find((row) => row.direction === "outbound" && row.toPhone === normalized) ?? null;
  },

  async latestPendingInvite(phone): Promise<PendingInvite | null> {
    const normalized = toE164(phone);
    if (!normalized) return null;
    const db = loadDb();
    const contactIds = new Set(db.contacts.filter((row) => row.phone === normalized).map((row) => row.id));
    const guestIds = new Set(db.guests.filter((row) => row.phone === normalized).map((row) => row.id));
    const matches = db.roster
      .filter((row) => {
        if (row.phone === normalized) return true;
        if (row.contactId && contactIds.has(row.contactId)) return true;
        if (row.guestSkaterId && guestIds.has(row.guestSkaterId)) return true;
        return false;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.createdAt.localeCompare(a.createdAt));
    for (const roster of matches) {
      const skate = db.skates.find((row) => row.id === roster.skateId);
      if (!skate || skate.status !== "scheduled" || new Date(skate.startsAt).getTime() <= Date.now()) continue;
      const rink = db.rinks.find((row) => row.id === skate.rinkId);
      if (!rink) continue;
      return { roster, skate, rink };
    }
    return null;
  },

  async applyInviteReply(rosterId, status) {
    return updateDb((db) => {
      const row = db.roster.find((entry) => entry.id === rosterId);
      if (!row) throw new RepoError("That invite is gone.");
      const skate = db.skates.find((item) => item.id === row.skateId);
      if (!skate || skate.status === "cancelled") throw new RepoError("This skate was cancelled.");
      const patch = inviteReplyPatch(row, priceForRole(skate, row.role), status);
      row.status = patch.status;
      row.paymentStatus = patch.paymentStatus;
      row.paymentMethod = patch.paymentMethod;
      row.updatedAt = nowIso();
      syncRosterCharge(db, row);
      return row;
    });
  },

  async listPlayerBalances(captainId) {
    const db = loadDb();
    db.charges ??= [];
    db.paymentReminders ??= [];
    const unpaid = db.charges.filter((charge) => charge.captainId === captainId && charge.status === "unpaid" && charge.amountCents > 0);
    const ids = [...new Set(unpaid.map((charge) => charge.contactId).filter((id): id is string => Boolean(id)))];
    return ids
      .map((contactId) => {
        const contact = db.contacts.find((item) => item.id === contactId);
        const rows = unpaid.filter((charge) => charge.contactId === contactId);
        const skates = rows
          .map((charge) => db.skates.find((skate) => skate.id === charge.skateId))
          .filter((skate): skate is NonNullable<typeof skate> => Boolean(skate));
        const oldest = skates.map((skate) => skate.startsAt).sort()[0] ?? null;
        const reminders = db.paymentReminders.filter((item) => item.contactId === contactId).sort((a, b) => b.sentAt.localeCompare(a.sentAt));
        return {
          contactId,
          fullName: contact?.fullName ?? "Player",
          phone: contact?.phone ?? null,
          email: contact?.email ?? null,
          owedCents: rows.reduce((sum, charge) => sum + charge.amountCents, 0),
          unpaidCount: rows.length,
          oldestUnpaidAt: oldest,
          lastRemindedAt: reminders[0]?.sentAt ?? null,
          reminderCount: reminders.length,
        };
      })
      .sort((a, b) => b.owedCents - a.owedCents || a.fullName.localeCompare(b.fullName));
  },

  async outstandingCents(captainId) {
    const rows = await this.listPlayerBalances(captainId);
    return rows.reduce((sum, row) => sum + row.owedCents, 0);
  },

  async listContactCharges(captainId, contactId) {
    const db = loadDb();
    return db.charges
      .filter((charge) => charge.captainId === captainId && charge.contactId === contactId && charge.status !== "void")
      .map((charge) => {
        const skate = db.skates.find((item) => item.id === charge.skateId);
        const rink = skate ? db.rinks.find((item) => item.id === skate.rinkId) : undefined;
        return {
          ...charge,
          skateTitle: skate?.title ?? "Skate",
          startsAt: skate?.startsAt ?? charge.createdAt,
          rinkName: rink?.name ?? "",
        };
      })
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  },

  async setChargeStatus(captainId, chargeId, status) {
    updateDb((db) => {
      const charge = db.charges.find((item) => item.id === chargeId && item.captainId === captainId);
      if (!charge) throw new RepoError("That charge is gone.");
      applyChargeStatus(db, charge, status);
    });
  },

  async settleContactBalance(captainId, contactId, status) {
    updateDb((db) => {
      for (const charge of db.charges) {
        if (charge.captainId !== captainId || charge.contactId !== contactId || charge.status !== "unpaid") continue;
        applyChargeStatus(db, charge, status);
      }
    });
  },

  async dueForRoster(rosterId) {
    const db = loadDb();
    const roster = db.roster.find((row) => row.id === rosterId);
    const empty = { priorCents: 0, thisCents: 0, totalCents: 0, instructions: null, skates: [] };
    if (!roster) return empty;
    const skate = db.skates.find((row) => row.id === roster.skateId);
    if (!skate) return empty;
    const captain = db.profiles.find((row) => row.id === skate.captainId);
    const instructions = resolvePaymentInstructions(skate.paymentInstructions, captain?.paymentInstructions);
    const price = priceForRole(skate, roster.role);
    const settled = paymentSettled(roster.paymentStatus) || price <= 0;
    const mine = db.charges.filter(
      (charge) => charge.captainId === skate.captainId && charge.contactId && charge.contactId === roster.contactId && charge.status === "unpaid" && charge.amountCents > 0,
    );
    const prior = mine.filter((charge) => charge.skateId !== skate.id);
    const priorCents = prior.reduce((sum, charge) => sum + charge.amountCents, 0);
    const thisCents = settled || roster.status === "out" ? 0 : price;
    const skates = [
      ...prior.map((charge) => chargeLabel(db, charge.skateId, charge.amountCents)),
      ...(thisCents > 0 ? [chargeLabel(db, skate.id, thisCents)] : []),
    ];
    return { priorCents, thisCents, totalCents: priorCents + thisCents, instructions, skates };
  },

  async recordPaymentReminder(captainId, contactId, channel) {
    updateDb((db) => {
      db.paymentReminders ??= [];
      db.paymentReminders.unshift({
        id: newId(),
        captainId,
        contactId,
        channel,
        sentAt: nowIso(),
      });
    });
  },

  async hasOutboundSms(phone) {
    const normalized = toE164(phone) ?? phone;
    const seen = new Set(["queued", "sending", "sent", "delivered", "accepted", "mock_sent"]);
    return (loadDb().smsMessages ?? []).some(
      (row) => row.direction === "outbound" && row.toPhone === normalized && seen.has(row.status),
    );
  },

  async paidClaimByPhone(phone) {
    const normalized = toE164(phone);
    if (!normalized) return null;
    const db = loadDb();
    const contactIds = new Set(db.contacts.filter((contact) => contact.phone === normalized).map((contact) => contact.id));
    const charges = db.charges.filter(
      (charge) => charge.status === "unpaid" && charge.amountCents > 0 && charge.contactId && contactIds.has(charge.contactId),
    );
    if (!charges.length) return null;
    const captainId = charges[0]!.captainId;
    const captain = db.profiles.find((row) => row.id === captainId);
    const contact = db.contacts.find((row) => row.id === charges[0]!.contactId);
    if (!captain || !contact) return null;
    const owedCents = charges.filter((charge) => charge.captainId === captainId && charge.contactId === contact.id).reduce((sum, charge) => sum + charge.amountCents, 0);
    return {
      captainId,
      captainName: captain.fullName,
      captainPhone: captain.phone,
      captainEmail: captain.email,
      captainEmailOptOut: captain.emailOptOut,
      contactName: contact.fullName,
      owedCents,
    };
  },

  async listPulse({ region, from, days }) {
    const db = loadDb();
    const until = from.getTime() + (days + 1) * 24 * 60 * 60 * 1000;
    const skates = (await demoRepo.listOpenSkates({ origin: null, miles: null, skill: null, region })).filter(
      (card) => new Date(card.startsAt).getTime() < until,
    );
    const sessions = db.rinkSessions
      .filter((row) => !row.hidden)
      .map((row) => ({ ...row, rink: db.rinks.find((rink) => rink.id === row.rinkId) }))
      .filter((row): row is RinkSession & { rink: Rink } => {
        if (!row.rink) return false;
        if (region && row.rink.region.toUpperCase() !== region.toUpperCase()) return false;
        const at = new Date(row.startsAt).getTime();
        return at > from.getTime() && at < until;
      })
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return { skates, sessions, sources: db.rinkSources, sessionsAvailable: true };
  },

  async createSubPost(captainId, fields) {
    return updateDb((db) => {
      const captain = requireProfile(db, captainId);
      if (captain.role !== "captain" && captain.role !== "admin") throw new RepoError("Only captains can post subs.");
      if (!db.rinks.some((row) => row.id === fields.rinkId)) throw new RepoError("Pick a rink.");
      const skate: Skate = {
        id: newId(),
        captainId,
        groupId: null,
        rinkId: fields.rinkId,
        title: fields.title,
        startsAt: fields.startsAt,
        endsAt: fields.endsAt,
        priceCents: fields.priceCents,
        totalSpots: fields.totalSpots,
        goalieSpots: fields.goalieSpots,
        goaliePriceCents: fields.goaliePriceCents,
        goaliePriceMode: fields.goaliePriceMode,
        skillLevel: fields.skillLevel,
        notes: fields.notes,
        paymentInstructions: null,
        openToPublic: fields.openToPublic,
        openGoaliesToPublic: fields.openGoaliesToPublic,
        status: "scheduled",
        kind: "sub",
        createdAt: nowIso(),
      };
      db.skates.push(skate);
      return skate;
    });
  },

  async listRinkSources() {
    return loadDb().rinkSources;
  },

  async listRinkSessionsAdmin({ from, days }) {
    const db = loadDb();
    const until = from.getTime() + days * 24 * 60 * 60 * 1000;
    return db.rinkSessions
      .map((row) => ({ ...row, rink: db.rinks.find((rink) => rink.id === row.rinkId) }))
      .filter((row): row is RinkSession & { rink: Rink } => {
        const at = new Date(row.startsAt).getTime();
        return Boolean(row.rink) && at > from.getTime() && at < until;
      })
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  },

  async saveScrapeRun(input) {
    return updateDb((db) => {
      let source = db.rinkSources.find((row) => row.rinkId === input.rinkId);
      if (!source) {
        source = { rinkId: input.rinkId, enabled: true, lastRunAt: null, lastStatus: null, lastError: null, lastCount: null };
        db.rinkSources.push(source);
      }
      source.lastRunAt = input.ranAt;
      source.lastStatus = input.status;
      source.lastError = input.error;
      if (input.status !== "ok" || !input.sessions) return { upserted: 0, removed: 0 };
      source.lastCount = input.sessions.length;
      const plan = planScrapeMerge(db.rinkSessions.filter((row) => row.rinkId === input.rinkId), input);
      for (const row of plan.upserts) {
        const existing = db.rinkSessions.find((item) => item.rinkId === input.rinkId && item.externalKey === row.externalKey);
        if (existing) Object.assign(existing, { ...row, id: existing.id, hidden: existing.hidden, createdAt: existing.createdAt });
        else db.rinkSessions.push({ ...row, id: newId(), hidden: false, createdAt: input.ranAt });
      }
      const removeIds = new Set(plan.removeIds);
      db.rinkSessions = db.rinkSessions.filter((row) => !removeIds.has(row.id));
      if (input.iceSlots) {
        const ice = planIceMerge(db.iceSlots, { rinkId: input.rinkId, slots: input.iceSlots, sourceUrl: input.sourceUrl, window: input.window, ranAt: input.ranAt });
        for (const row of ice.upserts) {
          const existing = db.iceSlots.find((item) => item.rinkId === input.rinkId && item.externalKey === row.externalKey);
          if (existing) Object.assign(existing, row);
          else db.iceSlots.push({ ...row, id: newId(), status: "open", createdAt: input.ranAt });
        }
        const gone = new Set(ice.removeIds);
        db.iceSlots = db.iceSlots.filter((row) => !gone.has(row.id));
      }
      return { upserted: plan.upserts.length, removed: plan.removeIds.length };
    });
  },

  async setRinkSourceEnabled(rinkId, enabled) {
    updateDb((db) => {
      const source = db.rinkSources.find((row) => row.rinkId === rinkId);
      if (source) source.enabled = enabled;
      else db.rinkSources.push({ rinkId, enabled, lastRunAt: null, lastStatus: null, lastError: null, lastCount: null });
    });
  },

  async createManualSessions(input) {
    const rows = manualRowsOrThrow(input);
    return updateDb((db) => {
      if (!db.rinks.some((row) => row.id === input.rinkId)) throw new RepoError("Pick a rink.");
      const created = rows.map((row) => ({ ...row, id: newId(), createdAt: nowIso() }));
      db.rinkSessions.push(...created);
      return created;
    });
  },

  async setRinkSessionHidden(id, hidden) {
    updateDb((db) => {
      const row = db.rinkSessions.find((item) => item.id === id);
      if (!row) throw new RepoError("That session is gone.");
      row.hidden = hidden;
    });
  },

  async deleteManualSession(id) {
    updateDb((db) => {
      const row = db.rinkSessions.find((item) => item.id === id);
      if (!row) return;
      if (row.source !== "manual") throw new RepoError("Hide scraped sessions instead. The next run would add them back.");
      db.rinkSessions = db.rinkSessions.filter((item) => item.id !== id);
    });
  },

  async listIceSlots({ from, days, rinkId }) {
    const db = loadDb();
    const until = from.getTime() + days * 86400000;
    const slots = db.iceSlots
      .filter((row) => row.status === "open" && Date.parse(row.startsAt) > from.getTime() && Date.parse(row.startsAt) < until && (!rinkId || row.rinkId === rinkId))
      .map((row) => iceWithRink(db, row))
      .filter((row): row is IceSlotWithRink => row !== null)
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
    return { slots, available: true };
  },

  async listIceSlotsAdmin({ from, days }) {
    const db = loadDb();
    const until = from.getTime() + days * 86400000;
    return db.iceSlots
      .filter((row) => Date.parse(row.startsAt) > from.getTime() && Date.parse(row.startsAt) < until)
      .map((row) => iceWithRink(db, row))
      .filter((row): row is IceSlotWithRink => row !== null)
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  },

  async createIceSlot(row) {
    return updateDb((db) => {
      if (!db.rinks.some((rink) => rink.id === row.rinkId)) throw new RepoError("Pick the rink.");
      const created = { ...row, id: newId(), createdAt: nowIso() };
      db.iceSlots.push(created);
      return iceWithRink(db, created)!;
    });
  },

  async countPendingIceSlots() {
    return loadDb().iceSlots.filter((row) => row.status === "pending" && Date.parse(row.startsAt) > Date.now()).length;
  },

  async setIceSlotStatus(id, status) {
    updateDb((db) => {
      const row = db.iceSlots.find((item) => item.id === id);
      if (!row) throw new RepoError("That ice slot is gone.");
      row.status = status;
    });
  },

  async deleteIceSlot(id) {
    updateDb((db) => {
      db.iceSlots = db.iceSlots.filter((item) => item.id !== id);
    });
  },
};

function iceWithRink(db: DemoDb, row: DemoDb["iceSlots"][number]): IceSlotWithRink | null {
  const rink = db.rinks.find((item) => item.id === row.rinkId);
  return rink ? { ...row, rink } : null;
}

function manualRowsOrThrow(input: Parameters<typeof manualSessionRows>[0]) {
  try {
    return manualSessionRows(input);
  } catch (error) {
    throw new RepoError(error instanceof Error ? error.message : "Check the session details.");
  }
}

function applyChargeStatus(db: DemoDb, charge: Charge, status: "paid" | "waived" | "unpaid") {
  const stamp = nowIso();
  charge.status = status;
  charge.paidAt = status === "paid" ? stamp : null;
  charge.updatedAt = stamp;
  const roster = charge.rosterId ? db.roster.find((row) => row.id === charge.rosterId) : undefined;
  if (!roster) return;
  if (status === "paid") roster.paymentStatus = "paid";
  else if (status === "waived") {
    roster.paymentStatus = "waived";
    roster.paymentMethod = null;
  } else roster.paymentStatus = "unpaid";
  roster.updatedAt = stamp;
}

function chargeLabel(db: DemoDb, skateId: string, amountCents: number) {
  const skate = db.skates.find((item) => item.id === skateId);
  const rink = skate ? db.rinks.find((item) => item.id === skate.rinkId) : undefined;
  const when = skate ? formatWhenShort(skate.startsAt) : "Skate";
  return { skateId, label: `${when} ${rink?.name ?? skate?.title ?? "Skate"}`, amountCents };
}
