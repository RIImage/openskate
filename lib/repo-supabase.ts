import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { newToken } from "@/lib/ids";
import { createSupabaseAdmin, createSupabaseServer } from "@/lib/supabase";
import { inSouthernNewEngland, matchesSkill, SOUTHERN_NEW_ENGLAND_QUERY, SOUTHERN_NEW_ENGLAND_RADIUS_MILES } from "@/shared/geo";
import { chargeDecision } from "@/shared/charges";
import { isEmail, isValidSlug, parsePlayerContact, toE164 } from "@/shared/phone";
import { inviteReplyPatch } from "@/shared/sms";
import { parsePaymentMethod, paymentSettled, resolvePaymentInstructions } from "@/shared/payments";
import { assignmentChanged, assignmentFromTeam, DEFAULT_SKATE_TEAMS, goaliesConfirmed, joinReuse, parseGoaliePriceMode, parsePlayerRole, priceForRole, skatersConfirmed, spotsRemaining } from "@/shared/roster";
import { addEasternDays, formatWhenShort, isWithinNextDays } from "@/shared/time";
import type { PulseSessionInput } from "@/shared/pulse";
import { manualSessionRows, parseSessionKind, planScrapeMerge } from "@/shared/rink-sessions";
import { skaterSpotsError } from "@/shared/subs";
import { planIceMerge, parseIceStatus, type IceSlotWithRink } from "@/shared/ice";
import { CAPTAIN_SMS_TEMPLATES } from "@/shared/sms-allowance";
import type { IceSlot } from "@/shared/types";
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
  SmsRosterStatus,
  Rink,
  RinkSession,
  RinkSource,
  RosterEntry,
  RosterStatus,
  Skate,
  SkateCard,
  SkillLevel,
  SkateTeam,
  TeamSide,
} from "@/shared/types";
import {
  RepoError,
  type ConfirmBundle,
  type PendingInvite,
  type PlayerBalance,
  type PlayerDue,
  type JoinBundle,
  type Repo,
  type SkateWithRink,
} from "@/lib/repo-types";

type Row = Record<string, unknown>;

function must<T>(data: T, error: { message: string } | null): T {
  if (error) throw new RepoError(error.message);
  return data;
}

function profileFrom(row: Row): Profile {
  return {
    id: String(row.id),
    role: row.role as Profile["role"],
    fullName: String(row.full_name),
    email: String(row.email),
    username: (row.username as string | null) ?? null,
    inviteToken: (row.invite_token as string | null) ?? null,
    active: Boolean(row.active),
    phone: (row.phone as string | null) ?? null,
    emailOptOut: Boolean(row.email_opt_out),
    unsubscribeToken: String(row.unsubscribe_token),
    paymentInstructions: (row.payment_instructions as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

function rinkFrom(row: Row): Rink {
  return {
    id: String(row.id),
    name: String(row.name),
    address: String(row.address),
    city: String(row.city),
    region: String(row.region),
    lat: Number(row.lat),
    lng: Number(row.lng),
    createdBy: (row.created_by as string | null) ?? null,
  };
}

function groupFrom(row: Row): Group {
  return {
    id: String(row.id),
    captainId: String(row.captain_id),
    name: String(row.name),
    weeklyReminderEnabled: Boolean(row.weekly_reminder_enabled),
    createdAt: String(row.created_at),
  };
}

function contactFrom(row: Row): Contact {
  return {
    id: String(row.id),
    captainId: String(row.captain_id),
    groupId: (row.group_id as string | null) ?? null,
    fullName: String(row.full_name),
    email: (row.email as string | null) ?? null,
    phone: (row.phone as string | null) ?? null,
    isRegular: Boolean(row.is_regular),
    isGoalie: Boolean(row.is_goalie),
    emailOptOut: Boolean(row.email_opt_out),
    unsubscribeToken: String(row.unsubscribe_token),
    createdAt: String(row.created_at),
  };
}

function skateFrom(row: Row): Skate {
  return {
    id: String(row.id),
    captainId: String(row.captain_id),
    groupId: (row.group_id as string | null) ?? null,
    rinkId: String(row.rink_id),
    title: String(row.title),
    startsAt: String(row.starts_at),
    endsAt: (row.ends_at as string | null) ?? null,
    priceCents: Number(row.price_cents),
    totalSpots: Number(row.total_spots),
    goalieSpots: Number(row.goalie_spots ?? 0),
    goaliePriceCents: Number(row.goalie_price_cents ?? 0),
    goaliePriceMode: parseGoaliePriceMode(row.goalie_price_mode),
    skillLevel: row.skill_level as SkillLevel,
    notes: (row.notes as string | null) ?? null,
    paymentInstructions: (row.payment_instructions as string | null) ?? null,
    openToPublic: Boolean(row.open_to_public),
    openGoaliesToPublic: Boolean(row.open_goalies_to_public),
    status: row.status as Skate["status"],
    kind: row.kind === "sub" ? "sub" : "pickup",
    createdAt: String(row.created_at),
  };
}

function rosterFrom(row: Row): RosterEntry {
  return {
    id: String(row.id),
    skateId: String(row.skate_id),
    contactId: (row.contact_id as string | null) ?? null,
    guestSkaterId: (row.guest_skater_id as string | null) ?? null,
    fullName: String(row.full_name),
    email: (row.email as string | null) ?? null,
    phone: (row.phone as string | null) ?? null,
    status: row.status as RosterStatus,
    role: parsePlayerRole(row.player_role),
    teamId: (row.team_id as string | null) ?? null,
    team: (row.team as TeamSide | null) ?? null,
    jerseyColor: (row.jersey_color as string | null) ?? null,
    isTeamCaptain: Boolean(row.is_team_captain),
    paymentMethod: parsePaymentMethod(row.payment_method),
    paymentStatus: row.payment_status as RosterEntry["paymentStatus"],
    confirmToken: String(row.confirm_token),
    emailOptOut: Boolean(row.email_opt_out),
    unsubscribeToken: String(row.unsubscribe_token),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function joinFrom(row: Row): JoinRequest {
  return {
    id: String(row.id),
    skateId: String(row.skate_id),
    guestSkaterId: String(row.guest_skater_id),
    fullName: String(row.full_name),
    email: row.email ? String(row.email) : null,
    phone: (row.phone as string | null) ?? null,
    paymentMethod: parsePaymentMethod(row.payment_method),
    teamId: (row.team_id as string | null) ?? null,
    role: parsePlayerRole(row.player_role),
    status: row.status as JoinRequest["status"],
    seenAt: (row.seen_at as string | null) ?? null,
    viewToken: String(row.view_token),
    createdAt: String(row.created_at),
  };
}

function teamFrom(row: Row): SkateTeam {
  return {
    id: String(row.id),
    skateId: String(row.skate_id),
    name: String(row.name),
    jerseyColor: String(row.jersey_color),
    sortOrder: Number(row.sort_order ?? 0),
  };
}

async function rosterCounts(client: SupabaseClient, skate: Skate) {
  const { data, error } = await client.from("skate_roster").select("status, player_role").eq("skate_id", skate.id);
  const rows = ((must(data, error) as Row[]) ?? []).map((row) => ({
    status: row.status as RosterStatus,
    role: parsePlayerRole(row.player_role),
  }));
  return {
    goaliesIn: goaliesConfirmed(rows),
    goalieSpots: skate.goalieSpots,
    skatersIn: skatersConfirmed(rows),
    skaterSpots: skate.totalSpots,
  };
}

async function loadTeam(client: SupabaseClient, skateId: string, teamId: string | null): Promise<SkateTeam | null> {
  if (!teamId) return null;
  const { data, error } = await client.from("skate_teams").select("*").eq("id", teamId).eq("skate_id", skateId).maybeSingle();
  must(data, error);
  if (!data) throw new RepoError("Pick a team from this skate.");
  return teamFrom(data as Row);
}

function smsFrom(row: Row): SmsMessage {
  return {
    id: String(row.id),
    direction: row.direction === "inbound" ? "inbound" : "outbound",
    fromPhone: (row.from_phone as string | null) ?? null,
    toPhone: (row.to_phone as string | null) ?? null,
    body: String(row.body ?? ""),
    twilioSid: (row.twilio_sid as string | null) ?? null,
    status: String(row.status ?? ""),
    skateId: (row.skate_id as string | null) ?? null,
    rosterId: (row.roster_id as string | null) ?? null,
    contactId: (row.contact_id as string | null) ?? null,
    joinRequestId: (row.join_request_id as string | null) ?? null,
    error: (row.error as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

function guestFrom(row: Row): GuestSkater {
  return {
    id: String(row.id),
    email: row.email ? String(row.email) : null,
    fullName: String(row.full_name),
    phone: (row.phone as string | null) ?? null,
    emailOptOut: Boolean(row.email_opt_out),
    unsubscribeToken: String(row.unsubscribe_token),
    createdAt: String(row.created_at),
  };
}

function paymentFrom(row: Row): Payment {
  return {
    id: String(row.id),
    skateId: String(row.skate_id),
    rosterId: (row.roster_id as string | null) ?? null,
    joinRequestId: (row.join_request_id as string | null) ?? null,
    guestSkaterId: (row.guest_skater_id as string | null) ?? null,
    stripeCheckoutSessionId: (row.stripe_checkout_session_id as string | null) ?? null,
    stripePaymentIntentId: (row.stripe_payment_intent_id as string | null) ?? null,
    amountCents: Number(row.amount_cents),
    applicationFeeCents: Number(row.application_fee_cents),
    currency: String(row.currency),
    status: row.status as Payment["status"],
    captainStripeAccountId: (row.captain_stripe_account_id as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

function connectFrom(row: Row): ConnectAccount {
  return {
    id: String(row.id),
    captainId: String(row.captain_id),
    stripeAccountId: String(row.stripe_account_id),
    chargesEnabled: Boolean(row.charges_enabled),
    payoutsEnabled: Boolean(row.payouts_enabled),
    detailsSubmitted: Boolean(row.details_submitted),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function noteFrom(row: Row): NotificationLog {
  return {
    id: String(row.id),
    channel: row.channel as NotificationLog["channel"],
    template: String(row.template),
    recipient: String(row.recipient),
    status: row.status as NotificationLog["status"],
    provider: (row.provider as string | null) ?? null,
    providerId: (row.provider_id as string | null) ?? null,
    error: (row.error as string | null) ?? null,
    subject: (row.subject as string | null) ?? null,
    skateId: (row.skate_id as string | null) ?? null,
    rosterId: (row.roster_id as string | null) ?? null,
    contactId: (row.contact_id as string | null) ?? null,
    groupId: (row.group_id as string | null) ?? null,
    metadata: (row.metadata as Record<string, string> | null) ?? null,
    createdAt: String(row.created_at),
  };
}

function cardFrom(row: Row): SkateCard {
  return {
    id: String(row.id),
    title: String(row.title),
    startsAt: String(row.starts_at),
    endsAt: (row.ends_at as string | null) ?? null,
    priceCents: Number(row.price_cents),
    totalSpots: Number(row.total_spots),
    spotsRemaining: Number(row.spots_remaining),
    goalieSpots: Number(row.goalie_spots ?? 0),
    goalieSpotsRemaining: Number(row.goalie_spots_remaining ?? 0),
    goaliePriceCents: Number(row.goalie_price_cents ?? 0),
    goaliePriceMode: parseGoaliePriceMode(row.goalie_price_mode),
    skillLevel: row.skill_level as SkillLevel,
    notes: (row.notes as string | null) ?? null,
    openToPublic: Boolean(row.open_to_public),
    openGoaliesToPublic: Boolean(row.open_goalies_to_public),
    status: "scheduled",
    rinkId: String(row.rink_id),
    rinkName: String(row.rink_name),
    rinkAddress: String(row.rink_address),
    rinkCity: String(row.rink_city),
    rinkRegion: String(row.rink_region),
    lat: Number(row.lat),
    lng: Number(row.lng),
    captainId: String(row.captain_id),
    captainName: String(row.captain_name),
    distanceMiles: Number(row.distance_miles),
    kind: row.kind === "sub" ? "sub" : "pickup",
  };
}

function rinkSessionFrom(row: Row): RinkSession {
  return {
    id: String(row.id),
    rinkId: String(row.rink_id),
    kind: parseSessionKind(row.kind) ?? "other",
    title: String(row.title ?? ""),
    startsAt: String(row.starts_at),
    endsAt: (row.ends_at as string | null) ?? null,
    priceText: (row.price_text as string | null) ?? null,
    source: row.source === "manual" ? "manual" : "scrape",
    sourceUrl: (row.source_url as string | null) ?? null,
    externalKey: String(row.external_key),
    hidden: Boolean(row.hidden),
    lastSeenAt: String(row.last_seen_at ?? row.created_at),
    createdAt: String(row.created_at),
  };
}

function rinkSourceFrom(row: Row): RinkSource {
  const status = row.last_status;
  return {
    rinkId: String(row.rink_id),
    enabled: row.enabled !== false,
    lastRunAt: (row.last_run_at as string | null) ?? null,
    lastStatus: status === "ok" || status === "error" || status === "blocked" || status === "skipped" ? status : null,
    lastError: (row.last_error as string | null) ?? null,
    lastCount: row.last_count == null ? null : Number(row.last_count),
  };
}

function iceSlotFrom(row: Row): IceSlot {
  return {
    id: String(row.id),
    rinkId: String(row.rink_id),
    startsAt: String(row.starts_at),
    endsAt: (row.ends_at as string | null) ?? null,
    priceText: (row.price_text as string | null) ?? null,
    contactName: (row.contact_name as string | null) ?? null,
    contact: (row.contact as string | null) ?? null,
    notes: (row.notes as string | null) ?? null,
    status: parseIceStatus(row.status) ?? "hidden",
    source: row.source === "scrape" ? "scrape" : row.source === "admin" ? "admin" : "posted",
    sourceUrl: (row.source_url as string | null) ?? null,
    externalKey: (row.external_key as string | null) ?? null,
    lastSeenAt: (row.last_seen_at as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

function iceWithRink(row: Row): IceSlotWithRink | null {
  const rink = row.rinks as Row | null;
  return rink ? { ...iceSlotFrom(row), rink: rinkFrom(rink) } : null;
}

function sessionWithRink(row: Row): PulseSessionInput | null {
  const rink = row.rinks as Row | null;
  if (!rink) return null;
  return { ...rinkSessionFrom(row), rink: rinkFrom(rink) };
}

function manualRowsOrThrow(input: Parameters<typeof manualSessionRows>[0]) {
  try {
    return manualSessionRows(input);
  } catch (error) {
    throw new RepoError(error instanceof Error ? error.message : "Check the session details.");
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

function adminOrThrow(admin: SupabaseClient | null): SupabaseClient {
  if (!admin) throw new RepoError("SUPABASE_SERVICE_ROLE_KEY is required for this action.");
  return admin;
}

export async function createSupabaseRepo(): Promise<Repo> {
  const supabase = await createSupabaseServer();
  const admin = createSupabaseAdmin();

  async function ownSkate(id: string, actorId: string): Promise<Skate> {
    const { data, error } = await supabase.from("skates").select("*").eq("id", id).maybeSingle();
    must(data, error);
    if (!data) throw new RepoError("That skate is not on your list.");
    const skate = skateFrom(data as Row);
    const { data: actor, error: actorError } = await supabase.from("profiles").select("role").eq("id", actorId).maybeSingle();
    must(actor, actorError);
    const role = actor ? String((actor as Row).role) : "";
    if (role !== "admin" && skate.captainId !== actorId) throw new RepoError("That skate is not on your list.");
    return skate;
  }

  return {
    async signIn(identifier, password) {
      const service = adminOrThrow(admin);
      let email = identifier.trim().toLowerCase();
      if (!email.includes("@")) {
        const { data, error } = await service.from("profiles").select("email").eq("username", email).maybeSingle();
        must(data, error);
        if (!data) return null;
        email = String((data as Row).email);
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return null;
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return null;
      const { data: profileRow } = await supabase.from("profiles").select("*").eq("id", userData.user.id).maybeSingle();
      if (!profileRow) {
        await supabase.auth.signOut();
        return null;
      }
      const profile = profileFrom(profileRow as Row);
      if (!profile.active) {
        await supabase.auth.signOut();
        return null;
      }
      return profile;
    },

    async signOut() {
      await supabase.auth.signOut();
    },

    async currentProfile() {
      const { data } = await supabase.auth.getUser();
      if (!data.user) return null;
      const { data: row } = await supabase.from("profiles").select("*").eq("id", data.user.id).maybeSingle();
      if (!row) return null;
      const profile = profileFrom(row as Row);
      return profile.active ? profile : null;
    },

    async listCaptains() {
      const service = adminOrThrow(admin);
      const { data, error } = await service.from("profiles").select("*").eq("role", "captain").order("full_name");
      return (must(data, error) as Row[]).map(profileFrom);
    },

    async staffById(id) {
      if (!admin) return null;
      const { data, error } = await admin.from("profiles").select("*").eq("id", id).maybeSingle();
      if (error || !data) return null;
      const profile = profileFrom(data as Row);
      if (profile.role !== "admin" && profile.role !== "captain") return null;
      return profile;
    },

    async publicPaymentNote(skateId) {
      if (!admin) return null;
      try {
        const skate = await loadSkate(admin, skateId);
        if (skate.status !== "scheduled" || (!skate.openToPublic && !skate.openGoaliesToPublic)) return null;
        const captain = await loadProfile(admin, skate.captainId);
        if (!captain.active) return null;
        return resolvePaymentInstructions(skate.paymentInstructions, captain.paymentInstructions);
      } catch {
        return null;
      }
    },

    async createCaptain(input) {
      const service = adminOrThrow(admin);
      const fullName = input.fullName.trim();
      const email = input.email.trim().toLowerCase();
      const username = input.username.trim().toLowerCase();
      if (fullName.length < 2) throw new RepoError("Enter the captain's name.");
      if (!isEmail(email)) throw new RepoError("Enter a valid email.");
      if (!isValidSlug(username)) throw new RepoError("Use a short slug: lowercase letters, numbers, and dashes.");
      if (input.password.length < 8) throw new RepoError("Use at least 8 characters for the password.");
      const parsedPhone = parsePlayerContact({ phone: input.phone, requirePhone: true });
      if (!parsedPhone.ok || !parsedPhone.phone) {
        throw new RepoError(parsedPhone.ok ? "Enter a mobile number, like (401) 555-1234." : parsedPhone.error);
      }
      const { data, error } = await service.auth.admin.createUser({
        email,
        password: input.password,
        email_confirm: true,
        app_metadata: { role: "captain" },
        user_metadata: { full_name: fullName, username },
      });
      if (error || !data.user) throw new RepoError(error?.message ?? "Could not create the captain.");
      const profile = {
        id: data.user.id,
        role: "captain",
        full_name: fullName,
        email,
        username,
        invite_token: newToken(),
        active: true,
        phone: parsedPhone.phone,
        unsubscribe_token: newToken(),
      };
      const inserted = await service.from("profiles").insert(profile).select("*").single();
      if (inserted.error) {
        await service.auth.admin.deleteUser(data.user.id);
        throw new RepoError(inserted.error.message);
      }
      return profileFrom(inserted.data as Row);
    },

    async resetCaptainPassword(id, password) {
      const service = adminOrThrow(admin);
      if (password.length < 8) throw new RepoError("Use at least 8 characters for the password.");
      const { error } = await service.auth.admin.updateUserById(id, { password });
      if (error) throw new RepoError(error.message);
      const { data, error: readError } = await service.from("profiles").select("*").eq("id", id).single();
      return profileFrom(must(data, readError) as Row);
    },

    async changeOwnPassword(currentPassword, newPassword) {
      if (newPassword.length < 8) throw new RepoError("Use at least 8 characters for the password.");
      const { data: userData, error: userError } = await supabase.auth.getUser();
      const email = userData.user?.email;
      const userId = userData.user?.id;
      if (userError || !email || !userId) throw new RepoError("Sign in again to change your password.");
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password: currentPassword });
      if (signInError) throw new RepoError("Current password is incorrect.");
      if (admin) {
        const { error } = await admin.auth.admin.updateUserById(userId, { password: newPassword });
        if (error) throw new RepoError("Could not update the password.");
        await supabase.auth.signInWithPassword({ email, password: newPassword });
        return;
      }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw new RepoError("Could not update the password.");
    },

    async setCaptainActive(id, active) {
      const service = adminOrThrow(admin);
      const { error: banError } = await service.auth.admin.updateUserById(id, {
        ban_duration: active ? "none" : "876000h",
      });
      if (banError) throw new RepoError(banError.message);
      const { data, error } = await service.from("profiles").update({ active }).eq("id", id).select("*").single();
      return profileFrom(must(data, error) as Row);
    },

    async getCaptainBySlug(slug) {
      const service = adminOrThrow(admin);
      const { data, error } = await service
        .from("profiles")
        .select("*")
        .eq("role", "captain")
        .eq("username", slug.toLowerCase())
        .maybeSingle();
      must(data, error);
      return data ? profileFrom(data as Row) : null;
    },

    async listRinks() {
      const { data, error } = await supabase.from("rinks").select("*").order("name");
      return (must(data, error) as Row[])
        .map(rinkFrom)
        .sort((a, b) => a.region.localeCompare(b.region) || a.city.localeCompare(b.city) || a.name.localeCompare(b.name));
    },

    async createRink(input) {
      if (!input.name.trim() || !input.address.trim()) throw new RepoError("A rink needs a name and address.");
      const { data, error } = await supabase
        .from("rinks")
        .insert({
          name: input.name.trim(),
          address: input.address.trim(),
          city: input.city.trim(),
          region: input.region.trim().toUpperCase(),
          lat: input.lat,
          lng: input.lng,
          created_by: input.createdBy,
        })
        .select("*")
        .single();
      return rinkFrom(must(data, error) as Row);
    },

    async listGroups(captainId) {
      const { data, error } = await supabase.from("groups").select("*").eq("captain_id", captainId);
      return (must(data, error) as Row[]).map(groupFrom);
    },

    async createGroup(captainId, name, weeklyReminderEnabled) {
      const trimmed = name.trim();
      if (trimmed.length < 2) throw new RepoError("Name the group.");
      const { data, error } = await supabase
        .from("groups")
        .insert({ captain_id: captainId, name: trimmed, weekly_reminder_enabled: weeklyReminderEnabled })
        .select("*")
        .single();
      return groupFrom(must(data, error) as Row);
    },

    async setGroupReminder(groupId, captainId, enabled) {
      const { data, error } = await supabase
        .from("groups")
        .update({ weekly_reminder_enabled: enabled })
        .eq("id", groupId)
        .eq("captain_id", captainId)
        .select("*")
        .single();
      return groupFrom(must(data, error) as Row);
    },

    async getGroup(id) {
      const service = admin ?? supabase;
      const { data, error } = await service.from("groups").select("*").eq("id", id).maybeSingle();
      must(data, error);
      return data ? groupFrom(data as Row) : null;
    },

    async listReminderGroups() {
      const service = adminOrThrow(admin);
      const { data, error } = await service.from("groups").select("*").eq("weekly_reminder_enabled", true);
      return (must(data, error) as Row[]).map(groupFrom);
    },

    async listContacts(captainId) {
      const { data, error } = await supabase.from("contacts").select("*").eq("captain_id", captainId).order("full_name");
      return (must(data, error) as Row[]).map(contactFrom);
    },

    async createContact(input) {
      const fullName = input.fullName.trim();
      if (fullName.length < 2) throw new RepoError("Enter a name.");
      const parsed = parsePlayerContact({ email: input.email, phone: input.phone, requirePhone: true });
      if (!parsed.ok || !parsed.phone) throw new RepoError(parsed.ok ? "Enter a mobile number, like (401) 555-1234." : parsed.error);
      const { email, phone } = parsed;
      const { data, error } = await supabase
        .from("contacts")
        .insert({
          captain_id: input.captainId,
          group_id: input.groupId,
          full_name: fullName,
          email,
          phone,
          is_regular: input.isRegular,
          is_goalie: input.isGoalie,
          unsubscribe_token: newToken(),
        })
        .select("*")
        .single();
      return contactFrom(must(data, error) as Row);
    },

    async updateContact(input) {
      const fullName = input.fullName.trim();
      if (fullName.length < 2) throw new RepoError("Enter a name.");
      const parsed = parsePlayerContact({ email: input.email, phone: input.phone, requirePhone: true });
      if (!parsed.ok || !parsed.phone) throw new RepoError(parsed.ok ? "Enter a mobile number, like (401) 555-1234." : parsed.error);
      const { email, phone } = parsed;
      const { data, error } = await supabase
        .from("contacts")
        .update({ full_name: fullName, email, phone, is_goalie: input.isGoalie })
        .eq("id", input.id)
        .eq("captain_id", input.captainId)
        .select("*")
        .single();
      const contact = contactFrom(must(data, error) as Row);
      await supabase
        .from("skate_roster")
        .update({ full_name: fullName, email, phone, updated_at: new Date().toISOString() })
        .eq("contact_id", contact.id);
      return contact;
    },

    async setContactRegular(id, captainId, isRegular) {
      const { data, error } = await supabase
        .from("contacts")
        .update({ is_regular: isRegular })
        .eq("id", id)
        .eq("captain_id", captainId)
        .select("*")
        .single();
      return contactFrom(must(data, error) as Row);
    },

    async setContactGoalie(id, captainId, isGoalie) {
      const { data, error } = await supabase
        .from("contacts")
        .update({ is_goalie: isGoalie })
        .eq("id", id)
        .eq("captain_id", captainId)
        .select("*")
        .single();
      return contactFrom(must(data, error) as Row);
    },

    async listOpenSkates({ origin, miles, skill, region }) {
      const point = origin ?? SOUTHERN_NEW_ENGLAND_QUERY;
      const radius = miles ?? SOUTHERN_NEW_ENGLAND_RADIUS_MILES;
      const { data, error } = await supabase.rpc("list_open_skates", {
        origin_lat: point.lat,
        origin_lng: point.lng,
        radius_miles: radius,
        skill: skill && skill !== "All" ? skill : null,
      });
      const rows = (must(data, error) as Row[]).map(cardFrom);
      return rows.filter(
        (card) =>
          matchesSkill(card.skillLevel, skill) &&
          inSouthernNewEngland(card.rinkRegion, region) &&
          (miles == null || card.distanceMiles <= miles),
      );
    },

    async getPublicSkate(id, origin) {
      const { data, error } = await supabase.rpc("get_open_skate", {
        skate: id,
        origin_lat: origin.lat,
        origin_lng: origin.lng,
      });
      must(data, error);
      const row = (data as Row[] | null)?.[0];
      return row ? cardFrom(row) : null;
    },

    async listAllSkates() {
      const { data, error } = await supabase
        .from("skates")
        .select("*, rinks(*), skate_roster(status, player_role)")
        .order("starts_at");
      const rows = must(data, error) as Row[];
      const { data: people, error: peopleError } = await supabase.from("profiles").select("id, full_name");
      must(people, peopleError);
      const names = new Map(((people ?? []) as Row[]).map((row) => [String(row.id), String(row.full_name ?? "Captain")]));
      return rows.map((row) => {
        const skate = skateFrom(row);
        const rink = rinkFrom(row.rinks as Row);
        const roster = (row.skate_roster as Row[]) ?? [];
        const entries = roster.map((item) => ({ status: item.status as RosterStatus, role: parsePlayerRole(item.player_role) }));
        return {
          ...skate,
          rink,
          spotsRemaining: spotsRemaining(skate.totalSpots, entries, "skater"),
          goalieSpotsRemaining: spotsRemaining(skate.goalieSpots, entries, "goalie"),
          inCount: entries.filter((item) => item.status === "in").length,
          pendingCount: entries.filter((item) => item.status === "pending").length,
          captainName: names.get(skate.captainId) ?? "Captain",
        };
      });
    },

    async updateSkate(id, actorId, input) {
      if (input.title.trim().length < 2) throw new RepoError("Name the skate.");
      if (!Number.isInteger(input.goalieSpots) || input.goalieSpots < 0 || input.goalieSpots > 4) {
        throw new RepoError("Goalie spots should be between 0 and 4.");
      }
      const existing = await ownSkate(id, actorId);
      const spotsError = skaterSpotsError(existing.kind, input.totalSpots);
      if (spotsError) throw new RepoError(spotsError);
      const { data, error } = await supabase
        .from("skates")
        .update({
          title: input.title.trim(),
          starts_at: input.startsAt,
          ends_at: input.endsAt,
          rink_id: input.rinkId,
          group_id: input.groupId,
          price_cents: input.priceCents,
          total_spots: input.totalSpots,
          goalie_spots: input.goalieSpots,
          goalie_price_cents: input.goaliePriceMode === "custom" ? input.goaliePriceCents : 0,
          goalie_price_mode: input.goaliePriceMode,
          skill_level: input.skillLevel,
          notes: input.notes?.trim() || null,
          payment_instructions: input.paymentInstructions?.trim() || null,
          open_to_public: input.openToPublic,
          open_goalies_to_public: input.openGoaliesToPublic,
        })
        .eq("id", id)
        .select("*")
        .single();
      return skateFrom(must(data, error) as Row);
    },

    async deleteSkate(id, actorId) {
      await ownSkate(id, actorId);
      const { error } = await supabase.from("skates").delete().eq("id", id);
      if (error) throw new RepoError(error.message);
    },

    async updateAccountNameEmail(id, input) {
      const service = adminOrThrow(admin);
      const fullName = input.fullName.trim();
      const email = input.email.trim().toLowerCase();
      if (fullName.length < 2) throw new RepoError("Enter a name.");
      if (!isEmail(email)) throw new RepoError("Enter a valid email.");
      const { data: current, error: readError } = await service.from("profiles").select("*").eq("id", id).maybeSingle();
      if (readError || !current) throw new RepoError(readError?.message ?? "That account is missing.");
      const profile = profileFrom(current as Row);
      if (profile.role !== "admin" && profile.role !== "captain") throw new RepoError("That account is not on this list.");
      if (profile.email.toLowerCase() !== email) {
        const { data: clash } = await service.from("profiles").select("id, full_name").ilike("email", email).neq("id", id).maybeSingle();
        if (clash) {
          throw new RepoError(`That email is already used by ${String((clash as Row).full_name)}. No new account was created.`);
        }
        const { error: authError } = await service.auth.admin.updateUserById(id, { email, email_confirm: true });
        if (authError) throw new RepoError(authError.message);
      }
      const { data, error } = await service.from("profiles").update({ full_name: fullName, email }).eq("id", id).select("*").single();
      return profileFrom(must(data, error) as Row);
    },

    async listCaptainSkates(captainId) {
      const { data, error } = await supabase
        .from("skates")
        .select("*, rinks(*), skate_roster(status, player_role)")
        .eq("captain_id", captainId)
        .order("starts_at");
      const rows = must(data, error) as Row[];
      return rows.map((row) => {
        const skate = skateFrom(row);
        const rink = rinkFrom(row.rinks as Row);
        const roster = (row.skate_roster as Row[]) ?? [];
        const entries = roster.map((item) => ({ status: item.status as RosterStatus, role: parsePlayerRole(item.player_role) }));
        return {
          ...skate,
          rink,
          spotsRemaining: spotsRemaining(skate.totalSpots, entries, "skater"),
          goalieSpotsRemaining: spotsRemaining(skate.goalieSpots, entries, "goalie"),
          inCount: entries.filter((item) => item.status === "in").length,
          pendingCount: entries.filter((item) => item.status === "pending").length,
        } satisfies SkateWithRink;
      });
    },

    async getSkate(id) {
      const service = admin ?? supabase;
      const { data, error } = await service.from("skates").select("*").eq("id", id).maybeSingle();
      must(data, error);
      return data ? skateFrom(data as Row) : null;
    },

    async getRink(id) {
      const { data, error } = await supabase.from("rinks").select("*").eq("id", id).maybeSingle();
      must(data, error);
      return data ? rinkFrom(data as Row) : null;
    },

    async createSkate(input) {
      if (input.title.trim().length < 2) throw new RepoError("Name the skate.");
      if (input.totalSpots < 2 || input.totalSpots > 40) throw new RepoError("Spots should be between 2 and 40.");
      if (!Number.isInteger(input.goalieSpots) || input.goalieSpots < 0 || input.goalieSpots > 4) {
        throw new RepoError("Goalie spots should be between 0 and 4.");
      }
      if (!Number.isInteger(input.goaliePriceCents) || input.goaliePriceCents < 0) {
        throw new RepoError("Enter a goalie price, or 0 if goalies skate free.");
      }
      const { data, error } = await supabase
        .from("skates")
        .insert({
          captain_id: input.captainId,
          group_id: input.groupId,
          rink_id: input.rinkId,
          title: input.title.trim(),
          starts_at: input.startsAt,
          ends_at: input.endsAt,
          price_cents: input.priceCents,
          total_spots: input.totalSpots,
          goalie_spots: input.goalieSpots,
          goalie_price_cents: input.goaliePriceMode === "custom" ? input.goaliePriceCents : 0,
          goalie_price_mode: input.goaliePriceMode,
          open_goalies_to_public: input.openGoaliesToPublic,
          skill_level: input.skillLevel,
          notes: input.notes?.trim() || null,
          open_to_public: input.openToPublic,
        })
        .select("*")
        .single();
      const skate = skateFrom(must(data, error) as Row);
      const teamInsert = await supabase.from("skate_teams").insert(
        DEFAULT_SKATE_TEAMS.map((team, index) => ({
          skate_id: skate.id,
          name: team.name,
          jersey_color: team.jerseyColor,
          sort_order: index,
        })),
      );
      if (teamInsert.error) throw new RepoError(teamInsert.error.message);
      if (input.addRegulars && input.groupId) {
        const { data: contacts } = await supabase
          .from("contacts")
          .select("*")
          .eq("group_id", input.groupId)
          .eq("captain_id", input.captainId)
          .eq("is_regular", true);
        const rows = ((contacts ?? []) as Row[]).map((contact) => ({
          skate_id: skate.id,
          contact_id: contact.id,
          full_name: contact.full_name,
          email: contact.email,
          phone: contact.phone,
          status: "pending",
          player_role: contact.is_goalie ? "goalie" : "skater",
          payment_status: "waived",
          confirm_token: newToken(),
          unsubscribe_token: newToken(),
          email_opt_out: contact.email_opt_out,
        }));
        if (rows.length) await supabase.from("skate_roster").insert(rows);
      }
      return skate;
    },

    async copySkateNextWeek(id, actorId) {
      const source = await ownSkate(id, actorId);
      const { data: teamRows, error: teamError } = await supabase.from("skate_teams").select("*").eq("skate_id", source.id).order("sort_order");
      const teams = (must(teamRows, teamError) as Row[]).map(teamFrom);
      const { data: rosterRows, error: rosterError } = await supabase.from("skate_roster").select("*").eq("skate_id", source.id);
      const roster = (must(rosterRows, rosterError) as Row[]).map(rosterFrom);
      const { data, error } = await supabase
        .from("skates")
        .insert({
          captain_id: source.captainId,
          group_id: source.groupId,
          rink_id: source.rinkId,
          title: source.title,
          starts_at: addEasternDays(source.startsAt, 7),
          ends_at: source.endsAt ? addEasternDays(source.endsAt, 7) : null,
          price_cents: source.priceCents,
          total_spots: source.totalSpots,
          goalie_spots: source.goalieSpots,
          goalie_price_cents: source.goaliePriceCents,
          goalie_price_mode: source.goaliePriceMode,
          skill_level: source.skillLevel,
          notes: source.notes,
          payment_instructions: source.paymentInstructions,
          open_to_public: source.openToPublic,
          open_goalies_to_public: source.openGoaliesToPublic,
          status: "scheduled",
          // Only send kind for subs, so copying a pickup skate still works before the Rink Pulse migration.
          ...(source.kind === "sub" ? { kind: "sub" } : {}),
        })
        .select("*")
        .single();
      const skate = skateFrom(must(data, error) as Row);
      if (teams.length) {
        const teamInsert = await supabase.from("skate_teams").insert(
          teams.map((team) => ({
            skate_id: skate.id,
            name: team.name,
            jersey_color: team.jerseyColor,
            sort_order: team.sortOrder,
          })),
        );
        if (teamInsert.error) throw new RepoError(teamInsert.error.message);
      }
      if (roster.length) {
        const rosterInsert = await supabase.from("skate_roster").insert(
          roster.map((row) => {
            const price = priceForRole(skate, row.role);
            return {
              skate_id: skate.id,
              contact_id: row.contactId,
              guest_skater_id: row.guestSkaterId,
              full_name: row.fullName,
              email: row.email,
              phone: row.phone,
              status: "pending",
              player_role: row.role,
              team_id: null,
              team: null,
              jersey_color: null,
              is_team_captain: false,
              payment_method: null,
              payment_status: row.paymentStatus === "season" ? "season" : price <= 0 ? "waived" : "unpaid",
              confirm_token: newToken(),
              unsubscribe_token: newToken(),
              email_opt_out: row.emailOptOut,
            };
          }),
        );
        if (rosterInsert.error) throw new RepoError(rosterInsert.error.message);
      }
      return skate;
    },

    async setSkatePublic(id, captainId, open) {
      await ownSkate(id, captainId);
      const { error } = await supabase.from("skates").update({ open_to_public: open }).eq("id", id);
      if (error) throw new RepoError(error.message);
    },

    async setOpenGoalies(id, captainId, open) {
      await ownSkate(id, captainId);
      const { error } = await supabase.from("skates").update({ open_goalies_to_public: open }).eq("id", id);
      if (error) throw new RepoError(error.message);
    },

    async setSkateGoalies(id, captainId, goalieSpots, goaliePriceCents, goaliePriceMode) {
      await ownSkate(id, captainId);
      if (!Number.isInteger(goalieSpots) || goalieSpots < 0 || goalieSpots > 4) {
        throw new RepoError("Goalie spots should be between 0 and 4.");
      }
      if (!Number.isInteger(goaliePriceCents) || goaliePriceCents < 0) {
        throw new RepoError("Enter a goalie price, or 0 if goalies skate free.");
      }
      const { error } = await supabase
        .from("skates")
        .update({
          goalie_spots: goalieSpots,
          goalie_price_cents: goaliePriceMode === "custom" ? goaliePriceCents : 0,
          goalie_price_mode: goaliePriceMode,
        })
        .eq("id", id);
      if (error) throw new RepoError(error.message);
    },

    async setSkateStatus(id, captainId, status) {
      await ownSkate(id, captainId);
      const { error } = await supabase.from("skates").update({ status }).eq("id", id);
      if (error) throw new RepoError(error.message);
    },

    async listRoster(skateId) {
      const service = admin ?? supabase;
      const { data, error } = await service.from("skate_roster").select("*").eq("skate_id", skateId).order("full_name");
      return (must(data, error) as Row[]).map(rosterFrom);
    },

    async listTeams(skateId) {
      const service = admin ?? supabase;
      const { data, error } = await service.from("skate_teams").select("*").eq("skate_id", skateId).order("sort_order").order("name");
      return (must(data, error) as Row[]).map(teamFrom);
    },

    async addSkateTeam(skateId, captainId, name, jerseyColor) {
      await ownSkate(skateId, captainId);
      const trimmedName = name.trim();
      const trimmedColor = jerseyColor.trim();
      if (trimmedName.length < 1 || trimmedName.length > 40) throw new RepoError("Team name should be 1–40 characters.");
      if (trimmedColor.length < 1 || trimmedColor.length > 40) throw new RepoError("Jersey color should be 1–40 characters.");
      const { data: existing } = await supabase.from("skate_teams").select("id, name").eq("skate_id", skateId);
      if ((existing ?? []).some((row) => String((row as Row).name).toLowerCase() === trimmedName.toLowerCase())) {
        throw new RepoError("That team is already on this skate.");
      }
      const { data, error } = await supabase
        .from("skate_teams")
        .insert({
          skate_id: skateId,
          name: trimmedName,
          jersey_color: trimmedColor,
          sort_order: (existing ?? []).length,
        })
        .select("*")
        .single();
      if (error?.message.toLowerCase().includes("duplicate") || error?.message.includes("skate_teams_skate_id_name_key")) {
        throw new RepoError("That team is already on this skate.");
      }
      return teamFrom(must(data, error) as Row);
    },

    async renameSkateTeam(skateId, captainId, teamId, name, jerseyColor) {
      await ownSkate(skateId, captainId);
      const trimmedName = name.trim();
      const trimmedColor = jerseyColor.trim();
      if (trimmedName.length < 1 || trimmedName.length > 40) throw new RepoError("Team name should be 1–40 characters.");
      if (trimmedColor.length < 1 || trimmedColor.length > 40) throw new RepoError("Jersey color should be 1–40 characters.");
      const { data: existing } = await supabase.from("skate_teams").select("id, name").eq("skate_id", skateId);
      if ((existing ?? []).some((row) => String((row as Row).id) !== teamId && String((row as Row).name).toLowerCase() === trimmedName.toLowerCase())) {
        throw new RepoError("That team is already on this skate.");
      }
      const { data, error } = await supabase
        .from("skate_teams")
        .update({ name: trimmedName, jersey_color: trimmedColor })
        .eq("id", teamId)
        .eq("skate_id", skateId)
        .select("*")
        .single();
      const team = teamFrom(must(data, error) as Row);
      const side = assignmentFromTeam(team, false).team;
      const rosterUpdate = await supabase
        .from("skate_roster")
        .update({ jersey_color: team.jerseyColor, team: side })
        .eq("skate_id", skateId)
        .eq("team_id", teamId);
      if (rosterUpdate.error) throw new RepoError(rosterUpdate.error.message);
      return team;
    },

    async removeSkateTeam(skateId, captainId, teamId) {
      await ownSkate(skateId, captainId);
      const cleared = await supabase
        .from("skate_roster")
        .update({ team_id: null, team: null, jersey_color: null, is_team_captain: false, updated_at: new Date().toISOString() })
        .eq("skate_id", skateId)
        .eq("team_id", teamId);
      if (cleared.error) throw new RepoError(cleared.error.message);
      await supabase.from("join_requests").update({ team_id: null }).eq("skate_id", skateId).eq("team_id", teamId);
      const { error } = await supabase.from("skate_teams").delete().eq("id", teamId).eq("skate_id", skateId);
      if (error) throw new RepoError(error.message);
    },

    async addContactToRoster(skateId, captainId, contactId) {
      const skate = await ownSkate(skateId, captainId);
      const { data: contactRow, error } = await supabase
        .from("contacts")
        .select("*")
        .eq("id", contactId)
        .eq("captain_id", skate.captainId)
        .maybeSingle();
      must(contactRow, error);
      if (!contactRow) throw new RepoError("That contact is not yours.");
      const contact = contactFrom(contactRow as Row);
      const { data: existing } = await supabase
        .from("skate_roster")
        .select("id")
        .eq("skate_id", skateId)
        .eq("contact_id", contactId)
        .maybeSingle();
      if (existing) throw new RepoError(`${contact.fullName} is already on this skate.`);
      const { data, error: insertError } = await supabase
        .from("skate_roster")
        .insert({
          skate_id: skateId,
          contact_id: contact.id,
          full_name: contact.fullName,
          email: contact.email,
          phone: contact.phone,
          status: "pending",
          player_role: contact.isGoalie ? "goalie" : "skater",
          payment_status: "waived",
          confirm_token: newToken(),
          unsubscribe_token: newToken(),
          email_opt_out: contact.emailOptOut,
        })
        .select("*")
        .single();
      return rosterFrom(must(data, insertError) as Row);
    },

    async addManualRoster(skateId, captainId, input) {
      await ownSkate(skateId, captainId);
      const fullName = input.fullName.trim();
      if (fullName.length < 2) throw new RepoError("Enter a name.");
      const parsed = parsePlayerContact({ email: input.email, phone: input.phone, requirePhone: true });
      if (!parsed.ok || !parsed.phone) throw new RepoError(parsed.ok ? "Enter a mobile number, like (401) 555-1234." : parsed.error);
      const { email, phone } = parsed;
      const { data, error } = await supabase
        .from("skate_roster")
        .insert({
          skate_id: skateId,
          full_name: fullName,
          email,
          phone,
          status: "pending",
          player_role: input.role,
          payment_status: "waived",
          confirm_token: newToken(),
          unsubscribe_token: newToken(),
        })
        .select("*")
        .single();
      return rosterFrom(must(data, error) as Row);
    },

    async setRosterStatus(id, captainId, status) {
      const service = admin ?? supabase;
      const { data: row, error } = await service.from("skate_roster").select("*").eq("id", id).maybeSingle();
      must(row, error);
      if (!row) throw new RepoError("That player is not on the roster.");
      const entry = rosterFrom(row as Row);
      await ownSkate(entry.skateId, captainId);
      const { data, error: updateError } = await supabase
        .from("skate_roster")
        .update({ status, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select("*")
        .single();
      const saved = rosterFrom(must(data, updateError) as Row);
      await syncRosterCharge(supabase, saved.id);
      return saved;
    },

    async setRosterRole(id, captainId, role) {
      const current = await thisGetRoster(id);
      const skate = await ownSkate(current.skateId, captainId);
      const patch: Record<string, string | null> = { player_role: role, updated_at: new Date().toISOString() };
      if (role === "goalie" && priceForRole(skate, "goalie") === 0 && current.status !== "out") {
        patch.payment_status = "waived";
        patch.payment_method = null;
      }
      const { data, error } = await supabase.from("skate_roster").update(patch).eq("id", id).select("*").single();
      const saved = rosterFrom(must(data, error) as Row);
      await syncRosterCharge(supabase, saved.id);
      return saved;
    },

    async setRosterStatusByToken(token, status, paymentMethod) {
      const service = adminOrThrow(admin);
      const { data: row, error } = await service.from("skate_roster").select("*").eq("confirm_token", token).maybeSingle();
      must(row, error);
      if (!row) throw new RepoError("This confirm link is not valid.");
      const entry = rosterFrom(row as Row);
      const skate = await loadSkate(service, entry.skateId);
      if (!skate || skate.status === "cancelled") throw new RepoError("This skate was cancelled.");
      const price = priceForRole(skate, entry.role);
      if (status === "in" && price > 0 && entry.paymentStatus !== "season" && paymentMethod !== "cash" && paymentMethod !== "app") {
        throw new RepoError("Choose cash or Venmo before you confirm in.");
      }
      const patch: Record<string, string | null> = { status, updated_at: new Date().toISOString() };
      if (status === "in" && price === 0) {
        patch.payment_status = "waived";
        patch.payment_method = null;
      } else if (status === "in" && paymentMethod) {
        patch.payment_method = paymentMethod;
        if (entry.paymentStatus === "waived") patch.payment_status = "unpaid";
      }
      const { data, error: updateError } = await service
        .from("skate_roster")
        .update(patch)
        .eq("id", entry.id)
        .select("*")
        .single();
      const saved = rosterFrom(must(data, updateError) as Row);
      await syncRosterCharge(service, saved.id);
      return saved;
    },

    async setRosterPayment(id, captainId, status) {
      const current = await thisGetRoster(id);
      await ownSkate(current.skateId, captainId);
      const { data, error } = await supabase
        .from("skate_roster")
        .update({ payment_status: status, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select("*")
        .single();
      const saved = rosterFrom(must(data, error) as Row);
      await syncRosterCharge(supabase, saved.id);
      return saved;
    },

    async setPaymentInstructions(captainId, text) {
      const { data, error } = await supabase
        .from("profiles")
        .update({ payment_instructions: text.trim() || null })
        .eq("id", captainId)
        .select("*")
        .single();
      return profileFrom(must(data, error) as Row);
    },

    async setCaptainPhone(captainId, phone) {
      const parsed = parsePlayerContact({ phone, requirePhone: true });
      if (!parsed.ok || !parsed.phone) throw new RepoError(parsed.ok ? "Enter a mobile number, like (401) 555-1234." : parsed.error);
      const { data, error } = await supabase
        .from("profiles")
        .update({ phone: parsed.phone })
        .eq("id", captainId)
        .select("*")
        .single();
      return profileFrom(must(data, error) as Row);
    },

    async setSkatePaymentInstructions(skateId, captainId, text) {
      await ownSkate(skateId, captainId);
      const { data, error } = await supabase
        .from("skates")
        .update({ payment_instructions: text.trim() || null })
        .eq("id", skateId)
        .select("*")
        .single();
      return skateFrom(must(data, error) as Row);
    },

    async setRosterAssignment(id, captainId, teamId, isTeamCaptain) {
      const current = await thisGetRoster(id);
      await ownSkate(current.skateId, captainId);
      const team = await loadTeam(supabase, current.skateId, teamId);
      const next = assignmentFromTeam(team, Boolean(team) && isTeamCaptain);
      const changed = assignmentChanged(current, next);
      let displaced: RosterEntry | null = null;
      if (next.isTeamCaptain && next.teamId) {
        const { data: previous } = await supabase
          .from("skate_roster")
          .select("*")
          .eq("skate_id", current.skateId)
          .eq("team_id", next.teamId)
          .eq("is_team_captain", true)
          .neq("id", id)
          .maybeSingle();
        if (previous) {
          displaced = rosterFrom(previous as Row);
          const cleared = await supabase
            .from("skate_roster")
            .update({ is_team_captain: false, updated_at: new Date().toISOString() })
            .eq("id", displaced.id);
          if (cleared.error) throw new RepoError(cleared.error.message);
          displaced = { ...displaced, isTeamCaptain: false };
        }
      }
      const { data, error } = await supabase
        .from("skate_roster")
        .update({
          team_id: next.teamId,
          team: next.team,
          jersey_color: next.jerseyColor,
          is_team_captain: next.isTeamCaptain,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select("*")
        .single();
      return { entry: rosterFrom(must(data, error) as Row), changed, displaced };
    },

    async getConfirmBundle(token) {
      const service = adminOrThrow(admin);
      const { data, error } = await service.from("skate_roster").select("*").eq("confirm_token", token).maybeSingle();
      must(data, error);
      if (!data) return null;
      const entry = rosterFrom(data as Row);
      const skate = await loadSkate(service, entry.skateId);
      const rink = await loadRink(service, skate.rinkId);
      const captain = await loadProfile(service, skate.captainId);
      if (!skate || !rink || !captain) return null;
      const team = entry.teamId ? await loadTeam(service, entry.skateId, entry.teamId).catch(() => null) : null;
      return {
        entry,
        skate,
        rink,
        captainName: captain.fullName,
        paymentInstructions: resolvePaymentInstructions(skate.paymentInstructions, captain.paymentInstructions),
        team,
        counts: await rosterCounts(service, skate),
      } satisfies ConfirmBundle;
    },

    async createJoinRequest(input) {
      const service = adminOrThrow(admin);
      const fullName = input.fullName.trim();
      if (fullName.length < 2) throw new RepoError("Enter your name.");
      const parsed = parsePlayerContact({ email: input.email, phone: input.phone, requirePhone: true });
      if (!parsed.ok || !parsed.phone) throw new RepoError(parsed.ok ? "Enter a mobile number, like (401) 555-1234." : parsed.error);
      const { email, phone } = parsed;
      const role = parsePlayerRole(input.role);
      const skate = await loadSkate(service, input.skateId);
      const captain = await loadProfile(service, skate.captainId);
      if (skate.status !== "scheduled" || !captain?.active) {
        throw new RepoError("That skate is not open.");
      }
      if (role === "goalie" && !skate.openGoaliesToPublic) throw new RepoError("Goalie spots are not on the marketplace.");
      if (role === "skater" && !skate.openToPublic) throw new RepoError("Skater spots are not on the marketplace.");
      const teamId = null;
      if (role === "goalie" && skate.goalieSpots <= 0) throw new RepoError("This skate isn't taking goalies.");
      const price = priceForRole(skate, role);
      const paymentMethod = price > 0 ? parsePaymentMethod(input.paymentMethod) : null;
      if (price > 0 && !paymentMethod) throw new RepoError("Choose cash or Venmo.");
      const { data: byPhone } = await service
        .from("join_requests")
        .select("*")
        .eq("skate_id", skate.id)
        .eq("phone", phone)
        .maybeSingle();
      let existing = byPhone;
      if (!existing && email) {
        const { data: byEmail } = await service
          .from("join_requests")
          .select("*")
          .eq("skate_id", skate.id)
          .eq("email", email)
          .maybeSingle();
        existing = byEmail;
      }
      if (existing) {
        const current = joinFrom(existing as Row);
        const reuse = joinReuse(current.status);
        if (reuse === "keep") return { request: current, created: false };
        if (reuse === "reopen") {
          const { data: rosterRows } = await service.from("skate_roster").select("status, player_role").eq("skate_id", skate.id);
          const entries = ((rosterRows ?? []) as Row[]).map((row) => ({
            status: row.status as RosterStatus,
            role: parsePlayerRole(row.player_role),
          }));
          const cap = role === "goalie" ? skate.goalieSpots : skate.totalSpots;
          if (spotsRemaining(cap, entries, role) <= 0) {
            throw new RepoError(role === "goalie" ? "No goalie spots left." : "No skater spots left.");
          }
        }
        const { error: updateError } = await service
          .from("join_requests")
          .update({
            payment_method: paymentMethod,
            team_id: teamId,
            player_role: role,
            seen_at: null,
            full_name: fullName,
            email,
            phone,
            ...(reuse === "reopen" ? { status: "pending" as const } : {}),
          })
          .eq("id", current.id);
        if (updateError) throw new RepoError(updateError.message);
        current.paymentMethod = paymentMethod;
        current.teamId = teamId;
        current.role = role;
        current.seenAt = null;
        current.fullName = fullName;
        current.email = email;
        current.phone = phone;
        if (reuse === "reopen") {
          current.status = "pending";
          return { request: current, created: true };
        }
        return { request: current, created: false };
      }
      const { data: rosterRows } = await service.from("skate_roster").select("status, player_role").eq("skate_id", skate.id);
      const entries = ((rosterRows ?? []) as Row[]).map((row) => ({
        status: row.status as RosterStatus,
        role: parsePlayerRole(row.player_role),
      }));
      const cap = role === "goalie" ? skate.goalieSpots : skate.totalSpots;
      if (spotsRemaining(cap, entries, role) <= 0) {
        throw new RepoError(role === "goalie" ? "No goalie spots left." : "No skater spots left.");
      }
      const { data: guestByPhone } = await service.from("guest_skaters").select("*").eq("phone", phone).maybeSingle();
      let guestRow = guestByPhone;
      if (!guestRow && email) {
        const { data: guestByEmail } = await service.from("guest_skaters").select("*").eq("email", email).maybeSingle();
        guestRow = guestByEmail;
      }
      let guest = guestRow ? guestFrom(guestRow as Row) : null;
      if (!guest) {
        const inserted = await service
          .from("guest_skaters")
          .insert({ email, full_name: fullName, phone, unsubscribe_token: newToken() })
          .select("*")
          .single();
        guest = guestFrom(must(inserted.data, inserted.error) as Row);
      } else {
        const updated = await service
          .from("guest_skaters")
          .update({ full_name: fullName, phone, email: guest.email ?? email })
          .eq("id", guest.id)
          .select("*")
          .single();
        if (updated.error) throw new RepoError(updated.error.message);
        guest = guestFrom(updated.data as Row);
      }
      const inserted = await service
        .from("join_requests")
        .insert({
          skate_id: skate.id,
          guest_skater_id: guest.id,
          full_name: fullName,
          email,
          phone,
          payment_method: paymentMethod,
          team_id: teamId,
          player_role: role,
          seen_at: null,
          view_token: newToken(),
        })
        .select("*")
        .single();
      return { request: joinFrom(must(inserted.data, inserted.error) as Row), created: true };
    },

    async listJoinRequests(captainId) {
      const { data: actor } = await supabase.from("profiles").select("role").eq("id", captainId).maybeSingle();
      let skateQuery = supabase.from("skates").select("id, title");
      if (!actor || String((actor as Row).role) !== "admin") skateQuery = skateQuery.eq("captain_id", captainId);
      const { data: skates, error } = await skateQuery;
      const skateRows = must(skates, error) as Row[];
      if (!skateRows.length) return [];
      const ids = skateRows.map((row) => String(row.id));
      const { data, error: joinError } = await supabase
        .from("join_requests")
        .select("*")
        .in("skate_id", ids)
        .order("created_at", { ascending: false });
      return (must(data, joinError) as Row[]).map((row) => ({
        ...joinFrom(row),
        skateTitle: String(skateRows.find((skate) => skate.id === row.skate_id)?.title ?? "Skate"),
      }));
    },

    async getJoinBundle(token) {
      const service = adminOrThrow(admin);
      const { data, error } = await service.from("join_requests").select("*").eq("view_token", token).maybeSingle();
      must(data, error);
      if (!data) return null;
      const request = joinFrom(data as Row);
      const skate = await loadSkate(service, request.skateId);
      const rink = await loadRink(service, skate.rinkId);
      const captain = await loadProfile(service, skate.captainId);
      const { data: rosterRow } = await service
        .from("skate_roster")
        .select("*")
        .eq("skate_id", skate.id)
        .eq("guest_skater_id", request.guestSkaterId)
        .maybeSingle();
      const roster = rosterRow ? rosterFrom(rosterRow as Row) : null;
      let payment: Payment | null = null;
      if (roster) {
        const { data: pay } = await service
          .from("payments")
          .select("*")
          .eq("roster_id", roster.id)
          .neq("status", "failed")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        payment = pay ? paymentFrom(pay as Row) : null;
      }
      const teamId = roster?.teamId ?? request.teamId;
      const team = teamId ? await loadTeam(service, skate.id, teamId).catch(() => null) : null;
      return {
        request,
        skate,
        rink,
        roster,
        payment,
        captainName: captain.fullName,
        paymentInstructions: resolvePaymentInstructions(skate.paymentInstructions, captain.paymentInstructions),
        team,
      } satisfies JoinBundle;
    },

    async markRequestsSeen(captainId) {
      const { data: actor } = await supabase.from("profiles").select("role").eq("id", captainId).maybeSingle();
      let skateQuery = supabase.from("skates").select("id");
      if (!actor || String((actor as Row).role) !== "admin") skateQuery = skateQuery.eq("captain_id", captainId);
      const { data: skates, error } = await skateQuery;
      const skateRows = must(skates, error) as Row[];
      if (!skateRows.length) return;
      const { error: updateError } = await supabase
        .from("join_requests")
        .update({ seen_at: new Date().toISOString() })
        .in(
          "skate_id",
          skateRows.map((row) => String(row.id)),
        )
        .eq("status", "pending")
        .is("seen_at", null);
      if (updateError) throw new RepoError(updateError.message);
    },

    async setJoinStatus(id, captainId, status, teamId, asRole) {
      const requestRow = await supabase.from("join_requests").select("*").eq("id", id).maybeSingle();
      must(requestRow.data, requestRow.error);
      if (!requestRow.data) throw new RepoError("That request is gone.");
      const request = joinFrom(requestRow.data as Row);
      const skate = await ownSkate(request.skateId, captainId);
      if (status === "approved" && asRole && asRole !== request.role) {
        await supabase.from("join_requests").update({ player_role: asRole }).eq("id", id);
        request.role = asRole;
      }
      if (status === "declined") {
        const { data, error } = await supabase.from("join_requests").update({ status: "declined" }).eq("id", id).select("*").single();
        return { request: joinFrom(must(data, error) as Row), roster: null };
      }
      const { data: existing } = await supabase
        .from("skate_roster")
        .select("*")
        .eq("skate_id", skate.id)
        .eq("guest_skater_id", request.guestSkaterId)
        .maybeSingle();
      const chosenId = teamId || request.teamId;
      const team = await loadTeam(supabase, skate.id, chosenId);
      if (existing) {
        await supabase.from("join_requests").update({ status: "approved", team_id: team?.id ?? null }).eq("id", id);
        let roster = rosterFrom(existing as Row);
        const role = parsePlayerRole(request.role);
        const patch: Record<string, string | boolean | null> = { player_role: role };
        if (priceForRole(skate, role) === 0) {
          patch.status = "in";
          patch.payment_status = "waived";
          patch.payment_method = null;
        } else if (!roster.paymentMethod && request.paymentMethod) {
          patch.payment_method = request.paymentMethod;
        }
        if (team) {
          const next = assignmentFromTeam(team, roster.isTeamCaptain && roster.teamId === team.id);
          patch.team_id = next.teamId;
          patch.team = next.team;
          patch.jersey_color = next.jerseyColor;
          patch.is_team_captain = next.isTeamCaptain;
        }
        if (Object.keys(patch).length) {
          const updated = await supabase.from("skate_roster").update(patch).eq("id", roster.id).select("*").single();
          roster = rosterFrom(must(updated.data, updated.error) as Row);
        }
        await syncRosterCharge(supabase, roster.id);
        return { request: { ...request, status: "approved" as const, teamId: team?.id ?? null }, roster };
      }
      const { data: rosterRows } = await supabase.from("skate_roster").select("status, player_role").eq("skate_id", skate.id);
      const entries = ((rosterRows ?? []) as Row[]).map((row) => ({
        status: row.status as RosterStatus,
        role: parsePlayerRole(row.player_role),
      }));
      const role = parsePlayerRole(request.role);
      const cap = role === "goalie" ? skate.goalieSpots : skate.totalSpots;
      if (role === "goalie" && skate.goalieSpots <= 0) throw new RepoError("This skate isn't taking goalies.");
      if (spotsRemaining(cap, entries, role) <= 0) {
        throw new RepoError(role === "goalie" ? "No goalie spots left to approve." : "No spots left to approve.");
      }
      const free = priceForRole(skate, role) === 0;
      const { data, error } = await supabase
        .from("skate_roster")
        .insert({
          skate_id: skate.id,
          guest_skater_id: request.guestSkaterId,
          full_name: request.fullName,
          email: request.email,
          phone: request.phone,
          status: free ? "in" : "pending",
          player_role: role,
          payment_method: free ? null : request.paymentMethod,
          payment_status: free ? "waived" : "unpaid",
          team_id: team?.id ?? null,
          team: team ? assignmentFromTeam(team, false).team : null,
          jersey_color: team?.jerseyColor ?? null,
          confirm_token: newToken(),
          unsubscribe_token: newToken(),
        })
        .select("*")
        .single();
      const roster = rosterFrom(must(data, error) as Row);
      await supabase.from("join_requests").update({ status: "approved", team_id: team?.id ?? null }).eq("id", id);
      await syncRosterCharge(supabase, roster.id);
      return { request: { ...request, status: "approved" as const, teamId: team?.id ?? null }, roster };
    },

    async getConnect(captainId) {
      const { data, error } = await supabase.from("connect_accounts").select("*").eq("captain_id", captainId).maybeSingle();
      must(data, error);
      return data ? connectFrom(data as Row) : null;
    },

    async updateConnectFlags(stripeAccountId, flags) {
      const service = adminOrThrow(admin);
      const { error } = await service
        .from("connect_accounts")
        .update({
          charges_enabled: flags.chargesEnabled,
          payouts_enabled: flags.payoutsEnabled,
          details_submitted: flags.detailsSubmitted,
          updated_at: new Date().toISOString(),
        })
        .eq("stripe_account_id", stripeAccountId);
      if (error) throw new RepoError(error.message);
    },

    async saveConnect(input) {
      const service = adminOrThrow(admin);
      const { data, error } = await service
        .from("connect_accounts")
        .upsert(
          {
            captain_id: input.captainId,
            stripe_account_id: input.stripeAccountId,
            charges_enabled: input.chargesEnabled,
            payouts_enabled: input.payoutsEnabled,
            details_submitted: input.detailsSubmitted,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "captain_id" },
        )
        .select("*")
        .single();
      return connectFrom(must(data, error) as Row);
    },

    async createPayment(input) {
      const service = adminOrThrow(admin);
      const { data: existing } = await service
        .from("payments")
        .select("*")
        .eq("roster_id", input.rosterId)
        .eq("status", "pending")
        .maybeSingle();
      if (existing) return paymentFrom(existing as Row);
      const { data, error } = await service
        .from("payments")
        .insert({
          skate_id: input.skateId,
          roster_id: input.rosterId,
          join_request_id: input.joinRequestId,
          guest_skater_id: input.guestSkaterId,
          amount_cents: input.amountCents,
          application_fee_cents: input.applicationFeeCents,
          captain_stripe_account_id: input.captainStripeAccountId,
        })
        .select("*")
        .single();
      await service.from("skate_roster").update({ payment_status: "pending" }).eq("id", input.rosterId);
      return paymentFrom(must(data, error) as Row);
    },

    async attachCheckout(paymentId, sessionId) {
      const service = adminOrThrow(admin);
      const { error } = await service.from("payments").update({ stripe_checkout_session_id: sessionId }).eq("id", paymentId);
      if (error) throw new RepoError(error.message);
    },

    async getPayment(id) {
      const service = adminOrThrow(admin);
      const { data, error } = await service.from("payments").select("*").eq("id", id).maybeSingle();
      must(data, error);
      return data ? paymentFrom(data as Row) : null;
    },

    async markPaymentPaid(id, stripe) {
      const service = adminOrThrow(admin);
      const { data, error } = await service.from("payments").select("*").eq("id", id).maybeSingle();
      must(data, error);
      if (!data) return null;
      const payment = paymentFrom(data as Row);
      if (payment.status === "paid") return payment;
      const { data: updated, error: updateError } = await service
        .from("payments")
        .update({ status: "paid", stripe_payment_intent_id: stripe?.paymentIntentId ?? payment.stripePaymentIntentId })
        .eq("id", id)
        .select("*")
        .single();
      if (payment.rosterId) {
        await service
          .from("skate_roster")
          .update({ status: "in", payment_status: "paid", updated_at: new Date().toISOString() })
          .eq("id", payment.rosterId);
        await syncRosterCharge(service, payment.rosterId);
      }
      return paymentFrom(must(updated, updateError) as Row);
    },

    async markPaymentPaidBySession(sessionId, paymentIntentId) {
      const service = adminOrThrow(admin);
      const { data, error } = await service.from("payments").select("id").eq("stripe_checkout_session_id", sessionId).maybeSingle();
      must(data, error);
      if (!data) return null;
      const id = String((data as Row).id);
      const current = await service.from("payments").select("*").eq("id", id).maybeSingle();
      must(current.data, current.error);
      if (!current.data) return null;
      const payment = paymentFrom(current.data as Row);
      if (payment.status === "paid") return payment;
      const updated = await service
        .from("payments")
        .update({ status: "paid", stripe_payment_intent_id: paymentIntentId ?? payment.stripePaymentIntentId })
        .eq("id", id)
        .select("*")
        .single();
      if (payment.rosterId) {
        await service
          .from("skate_roster")
          .update({ status: "in", payment_status: "paid", updated_at: new Date().toISOString() })
          .eq("id", payment.rosterId);
        await syncRosterCharge(service, payment.rosterId);
      }
      return paymentFrom(must(updated.data, updated.error) as Row);
    },

    async countCaptainSms(captainId, sinceIso) {
      const service = adminOrThrow(admin);
      const { count, error } = await service
        .from("notification_log")
        .select("id", { count: "exact", head: true })
        .eq("channel", "sms")
        .in("status", ["sent", "mock_sent"])
        .in("template", [...CAPTAIN_SMS_TEMPLATES])
        .eq("metadata->>captainId", captainId)
        .gte("created_at", sinceIso);
      if (error) throw new RepoError(error.message);
      return count ?? 0;
    },

    async logNotification(entry) {
      const service = adminOrThrow(admin);
      const { data, error } = await service
        .from("notification_log")
        .insert({
          channel: entry.channel,
          template: entry.template,
          recipient: entry.recipient,
          status: entry.status,
          provider: entry.provider,
          provider_id: entry.providerId,
          error: entry.error,
          subject: entry.subject,
          skate_id: entry.skateId,
          roster_id: entry.rosterId,
          contact_id: entry.contactId,
          group_id: entry.groupId,
          metadata: entry.metadata,
        })
        .select("*")
        .single();
      return noteFrom(must(data, error) as Row);
    },

    async listNotifications(filter) {
      const service = admin ?? supabase;
      let query = service.from("notification_log").select("*").order("created_at", { ascending: false }).limit(filter?.limit ?? 40);
      if (filter?.skateId) query = query.eq("skate_id", filter.skateId);
      const { data, error } = await query;
      return (must(data, error) as Row[]).map(noteFrom);
    },

    async hasWeeklyReminder(groupId, recipient, weekKey) {
      const service = adminOrThrow(admin);
      const { data, error } = await service
        .from("notification_log")
        .select("id, status, metadata")
        .eq("template", "weekly_reminder")
        .eq("group_id", groupId)
        .eq("recipient", recipient)
        .limit(20);
      const rows = must(data, error) as Row[];
      return rows.some((row) => {
        const meta = row.metadata as { weekKey?: string } | null;
        return meta?.weekKey === weekKey && (row.status === "sent" || row.status === "mock_sent");
      });
    },

    async unsubscribe(token, optedOut) {
      const service = adminOrThrow(admin);
      let found = false;
      let email: string | null = null;
      const tables = ["contacts", "guest_skaters", "skate_roster", "profiles"] as const;
      for (const table of tables) {
        const { data } = await service.from(table).select("*").eq("unsubscribe_token", token);
        for (const row of (data ?? []) as Row[]) {
          found = true;
          email = email ?? (row.email as string | null) ?? null;
          await service.from(table).update({ email_opt_out: optedOut }).eq("id", row.id);
          if (table === "contacts") {
            await service.from("skate_roster").update({ email_opt_out: optedOut }).eq("contact_id", row.id);
          }
          if (table === "guest_skaters") {
            await service.from("skate_roster").update({ email_opt_out: optedOut }).eq("guest_skater_id", row.id);
          }
        }
      }
      return { found, email };
    },

    async listGroupRegulars(groupId) {
      const service = admin ?? supabase;
      const { data, error } = await service.from("contacts").select("*").eq("group_id", groupId).eq("is_regular", true);
      return (must(data, error) as Row[]).map(contactFrom);
    },

    async listGroupSkatesUpcoming(groupId, withinDays) {
      const service = admin ?? supabase;
      const { data, error } = await service
        .from("skates")
        .select("*, rinks(*)")
        .eq("group_id", groupId)
        .eq("status", "scheduled");
      const rows = must(data, error) as Row[];
      return rows
        .map((row) => ({ ...skateFrom(row), rink: rinkFrom(row.rinks as Row) }))
        .filter((skate) => isWithinNextDays(skate.startsAt, withinDays));
    },

    async findRosterForContact(skateId, contactId) {
      const service = admin ?? supabase;
      const { data, error } = await service
        .from("skate_roster")
        .select("*")
        .eq("skate_id", skateId)
        .eq("contact_id", contactId)
        .maybeSingle();
      must(data, error);
      return data ? rosterFrom(data as Row) : null;
    },

    async getContact(id) {
      const service = admin ?? supabase;
      const { data, error } = await service.from("contacts").select("*").eq("id", id).maybeSingle();
      must(data, error);
      return data ? contactFrom(data as Row) : null;
    },

    async getGuest(id) {
      const service = admin ?? supabase;
      const { data, error } = await service.from("guest_skaters").select("*").eq("id", id).maybeSingle();
      must(data, error);
      return data ? guestFrom(data as Row) : null;
    },

    async isSmsOptedOut(phone) {
      const service = adminOrThrow(admin);
      const normalized = toE164(phone) ?? phone;
      const { data, error } = await service.from("sms_opt_outs").select("opted_out").eq("phone", normalized).maybeSingle();
      if (error) throw new RepoError(error.message);
      return Boolean(data?.opted_out);
    },

    async setSmsOptOut(phone, optedOut) {
      const service = adminOrThrow(admin);
      const normalized = toE164(phone);
      if (!normalized) throw new RepoError("That phone number is not valid.");
      const stamp = new Date().toISOString();
      const { error } = await service.from("sms_opt_outs").upsert({
        phone: normalized,
        opted_out: optedOut,
        opted_out_at: optedOut ? stamp : null,
        updated_at: stamp,
      });
      if (error) throw new RepoError(error.message);
    },

    async logSms(entry) {
      const service = adminOrThrow(admin);
      if (entry.twilioSid) {
        const { data: existing } = await service.from("sms_messages").select("*").eq("twilio_sid", entry.twilioSid).maybeSingle();
        if (existing) return { message: smsFrom(existing as Row), duplicate: true };
      }
      const { data, error } = await service
        .from("sms_messages")
        .insert({
          direction: entry.direction,
          from_phone: entry.fromPhone,
          to_phone: entry.toPhone,
          body: entry.body,
          twilio_sid: entry.twilioSid,
          status: entry.status,
          skate_id: entry.skateId,
          roster_id: entry.rosterId,
          contact_id: entry.contactId,
          join_request_id: entry.joinRequestId,
          error: entry.error,
        })
        .select("*")
        .single();
      if (error && entry.twilioSid && /duplicate|unique/i.test(error.message)) {
        const { data: existing } = await service.from("sms_messages").select("*").eq("twilio_sid", entry.twilioSid).maybeSingle();
        if (existing) return { message: smsFrom(existing as Row), duplicate: true };
      }
      return { message: smsFrom(must(data, error) as Row), duplicate: false };
    },

    async updateSmsStatus(twilioSid, status, errorText) {
      const service = adminOrThrow(admin);
      const { error } = await service.from("sms_messages").update({ status, error: errorText }).eq("twilio_sid", twilioSid);
      if (error) throw new RepoError(error.message);
    },

    async latestSmsByRoster(skateId) {
      const service = admin ?? supabase;
      const { data, error } = await service
        .from("sms_messages")
        .select("roster_id, status, error, created_at, direction")
        .eq("skate_id", skateId)
        .eq("direction", "outbound")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) return [];
      const latest = new Map<string, SmsRosterStatus>();
      for (const row of (data ?? []) as Row[]) {
        const rosterId = row.roster_id ? String(row.roster_id) : "";
        if (!rosterId || latest.has(rosterId)) continue;
        latest.set(rosterId, { rosterId, status: String(row.status), error: (row.error as string | null) ?? null });
      }
      return [...latest.values()];
    },

    async optedOutPhones(phones) {
      const unique = [...new Set(phones.filter(Boolean))];
      if (!unique.length) return [];
      const service = admin ?? supabase;
      const { data, error } = await service.from("sms_opt_outs").select("phone").in("phone", unique).eq("opted_out", true);
      if (error) return [];
      return ((data ?? []) as Row[]).map((row) => String(row.phone));
    },

    async latestSmsTo(phone) {
      const service = admin ?? supabase;
      const normalized = toE164(phone) ?? phone;
      const { data, error } = await service
        .from("sms_messages")
        .select("*")
        .eq("direction", "outbound")
        .eq("to_phone", normalized)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error || !data) return null;
      return smsFrom(data as Row);
    },

    async latestPendingInvite(phone): Promise<PendingInvite | null> {
      const service = adminOrThrow(admin);
      const normalized = toE164(phone);
      if (!normalized) return null;
      const [{ data: contacts }, { data: guests }] = await Promise.all([
        service.from("contacts").select("id").eq("phone", normalized),
        service.from("guest_skaters").select("id").eq("phone", normalized),
      ]);
      const contactIds = ((contacts ?? []) as Row[]).map((row) => String(row.id));
      const guestIds = ((guests ?? []) as Row[]).map((row) => String(row.id));
      const ors = [`phone.eq.${normalized}`];
      if (contactIds.length) ors.push(`contact_id.in.(${contactIds.join(",")})`);
      if (guestIds.length) ors.push(`guest_skater_id.in.(${guestIds.join(",")})`);
      const { data, error } = await service
        .from("skate_roster")
        .select("*")
        .or(ors.join(","))
        .order("updated_at", { ascending: false })
        .limit(20);
      if (error) throw new RepoError(error.message);
      for (const row of (data ?? []) as Row[]) {
        const roster = rosterFrom(row);
        const skate = await loadSkate(service, roster.skateId).catch(() => null);
        if (!skate || skate.status !== "scheduled" || new Date(skate.startsAt).getTime() <= Date.now()) continue;
        const rink = await loadRink(service, skate.rinkId).catch(() => null);
        if (!rink) continue;
        return { roster, skate, rink };
      }
      return null;
    },

    async applyInviteReply(rosterId, status) {
      const service = adminOrThrow(admin);
      const { data, error } = await service.from("skate_roster").select("*").eq("id", rosterId).maybeSingle();
      if (error) throw new RepoError(error.message);
      if (!data) throw new RepoError("That invite is gone.");
      const entry = rosterFrom(data as Row);
      const skate = await loadSkate(service, entry.skateId);
      if (skate.status === "cancelled") throw new RepoError("This skate was cancelled.");
      const patch = inviteReplyPatch(entry, priceForRole(skate, entry.role), status);
      const { data: updated, error: updateError } = await service
        .from("skate_roster")
        .update({
          status: patch.status,
          payment_status: patch.paymentStatus,
          payment_method: patch.paymentMethod,
          updated_at: new Date().toISOString(),
        })
        .eq("id", entry.id)
        .select("*")
        .single();
      const saved = rosterFrom(must(updated, updateError) as Row);
      await syncRosterCharge(service, saved.id);
      return saved;
    },

    async listPlayerBalances(captainId) {
      const { data, error } = await supabase
        .from("charges")
        .select("*, contacts(full_name, phone, email), skates(starts_at)")
        .eq("captain_id", captainId)
        .eq("status", "unpaid")
        .gt("amount_cents", 0);
      if (error) return [];
      const reminders = await supabase.from("payment_reminders").select("contact_id, sent_at").eq("captain_id", captainId);
      const reminderRows = (reminders.data ?? []) as Row[];
      const grouped = new Map<string, PlayerBalance>();
      for (const row of (data ?? []) as Row[]) {
        const contactId = row.contact_id ? String(row.contact_id) : "";
        if (!contactId) continue;
        const contact = (row.contacts ?? {}) as Row;
        const skate = (row.skates ?? {}) as Row;
        const current = grouped.get(contactId) ?? {
          contactId,
          fullName: String(contact.full_name ?? "Player"),
          phone: (contact.phone as string | null) ?? null,
          email: (contact.email as string | null) ?? null,
          owedCents: 0,
          unpaidCount: 0,
          oldestUnpaidAt: null,
          lastRemindedAt: null,
          reminderCount: 0,
        };
        current.owedCents += Number(row.amount_cents ?? 0);
        current.unpaidCount += 1;
        const starts = skate.starts_at ? String(skate.starts_at) : null;
        if (starts && (!current.oldestUnpaidAt || starts < current.oldestUnpaidAt)) current.oldestUnpaidAt = starts;
        grouped.set(contactId, current);
      }
      for (const balance of grouped.values()) {
        const mine = reminderRows.filter((item) => String(item.contact_id) === balance.contactId);
        balance.reminderCount = mine.length;
        balance.lastRemindedAt = mine.map((item) => String(item.sent_at)).sort().at(-1) ?? null;
      }
      return [...grouped.values()].sort((a, b) => b.owedCents - a.owedCents || a.fullName.localeCompare(b.fullName));
    },

    async outstandingCents(captainId) {
      const { data, error } = await supabase
        .from("charges")
        .select("amount_cents")
        .eq("captain_id", captainId)
        .eq("status", "unpaid");
      if (error || !data) return 0;
      return (data as Row[]).reduce((sum, row) => sum + Number(row.amount_cents ?? 0), 0);
    },

    async listContactCharges(captainId, contactId) {
      const { data, error } = await supabase
        .from("charges")
        .select("*, skates(title, starts_at, rink_id, rinks(name))")
        .eq("captain_id", captainId)
        .eq("contact_id", contactId)
        .neq("status", "void")
        .order("created_at");
      if (error) return [];
      return ((data ?? []) as Row[]).map((row) => {
        const skate = (row.skates ?? {}) as Row;
        const rink = (skate.rinks ?? {}) as Row;
        return {
          ...chargeFrom(row),
          skateTitle: String(skate.title ?? "Skate"),
          startsAt: String(skate.starts_at ?? row.created_at),
          rinkName: String(rink.name ?? ""),
        };
      });
    },

    async setChargeStatus(captainId, chargeId, status) {
      await applyChargeStatus(supabase, captainId, chargeId, status);
    },

    async settleContactBalance(captainId, contactId, status) {
      const { data, error } = await supabase
        .from("charges")
        .select("id")
        .eq("captain_id", captainId)
        .eq("contact_id", contactId)
        .eq("status", "unpaid");
      if (error) throw new RepoError(error.message);
      for (const row of (data ?? []) as Row[]) {
        await applyChargeStatus(supabase, captainId, String(row.id), status);
      }
    },

    async dueForRoster(rosterId) {
      const empty = { priorCents: 0, thisCents: 0, totalCents: 0, instructions: null, skates: [] as PlayerDue["skates"] };
      const service = admin ?? supabase;
      const { data, error } = await service.from("skate_roster").select("*").eq("id", rosterId).maybeSingle();
      if (error || !data) return empty;
      const roster = rosterFrom(data as Row);
      const skate = await loadSkate(service, roster.skateId).catch(() => null);
      if (!skate) return empty;
      const captain = await loadProfile(service, skate.captainId).catch(() => null);
      const instructions = resolvePaymentInstructions(skate.paymentInstructions, captain?.paymentInstructions);
      const price = priceForRole(skate, roster.role);
      const settled = paymentSettled(roster.paymentStatus) || price <= 0 || roster.status === "out";
      if (!roster.contactId) {
        const thisCents = settled ? 0 : price;
        return {
          priorCents: 0,
          thisCents,
          totalCents: thisCents,
          instructions,
          skates: thisCents > 0 ? [{ skateId: skate.id, label: `${formatWhenShort(skate.startsAt)}`, amountCents: thisCents }] : [],
        };
      }
      const { data: charges } = await service
        .from("charges")
        .select("*, skates(title, starts_at, rink_id, rinks(name))")
        .eq("captain_id", skate.captainId)
        .eq("contact_id", roster.contactId)
        .eq("status", "unpaid")
        .gt("amount_cents", 0);
      const rows = (charges ?? []) as Row[];
      const prior = rows.filter((row) => String(row.skate_id) !== skate.id);
      const priorCents = prior.reduce((sum, row) => sum + Number(row.amount_cents ?? 0), 0);
      const thisCents = settled ? 0 : price;
      const skates = [
        ...prior.map((row) => chargeSkateLabel(row)),
        ...(thisCents > 0 ? [{ skateId: skate.id, label: formatWhenShort(skate.startsAt), amountCents: thisCents }] : []),
      ];
      return { priorCents, thisCents, totalCents: priorCents + thisCents, instructions, skates };
    },

    async recordPaymentReminder(captainId, contactId, channel) {
      const service = admin ?? supabase;
      const { error } = await service.from("payment_reminders").insert({ captain_id: captainId, contact_id: contactId, channel });
      if (error) console.error(error);
    },

    async hasOutboundSms(phone) {
      const service = admin ?? supabase;
      const normalized = toE164(phone) ?? phone;
      const { data, error } = await service
        .from("sms_messages")
        .select("id")
        .eq("direction", "outbound")
        .eq("to_phone", normalized)
        .in("status", ["queued", "sending", "sent", "delivered", "accepted", "mock_sent"])
        .limit(1);
      if (error) throw new RepoError(error.message);
      return (data ?? []).length > 0;
    },

    async paidClaimByPhone(phone) {
      const service = adminOrThrow(admin);
      const normalized = toE164(phone);
      if (!normalized) return null;
      const { data: contacts } = await service.from("contacts").select("id, full_name, captain_id").eq("phone", normalized);
      const ids = ((contacts ?? []) as Row[]).map((row) => String(row.id));
      if (!ids.length) return null;
      const { data: charges } = await service
        .from("charges")
        .select("*")
        .in("contact_id", ids)
        .eq("status", "unpaid")
        .gt("amount_cents", 0);
      const rows = (charges ?? []) as Row[];
      if (!rows.length) return null;
      const captainId = String(rows[0]!.captain_id);
      const contactId = String(rows[0]!.contact_id);
      const captain = await loadProfile(service, captainId).catch(() => null);
      const contact = ((contacts ?? []) as Row[]).find((row) => String(row.id) === contactId);
      if (!captain || !contact) return null;
      const owedCents = rows
        .filter((row) => String(row.captain_id) === captainId && String(row.contact_id) === contactId)
        .reduce((sum, row) => sum + Number(row.amount_cents ?? 0), 0);
      return {
        captainId,
        captainName: captain.fullName,
        captainPhone: captain.phone,
        captainEmail: captain.email,
        captainEmailOptOut: captain.emailOptOut,
        contactName: String(contact.full_name),
        owedCents,
      };
    },

    async listPulse({ region, from, days }) {
      const until = new Date(from.getTime() + (days + 1) * DAY_MS);
      const { data, error } = await supabase.rpc("list_open_skates", {
        origin_lat: SOUTHERN_NEW_ENGLAND_QUERY.lat,
        origin_lng: SOUTHERN_NEW_ENGLAND_QUERY.lng,
        radius_miles: SOUTHERN_NEW_ENGLAND_RADIUS_MILES,
        skill: null,
      });
      const skates = (must(data, error) as Row[])
        .map(cardFrom)
        .filter((card) => inSouthernNewEngland(card.rinkRegion, region) && new Date(card.startsAt) < until);
      // Rink sessions are optional: before the Rink Pulse migration runs the
      // tables don't exist, and the feed shows captain posts only.
      const sessionsRead = await supabase
        .from("rink_sessions")
        .select("*, rinks(*)")
        .eq("hidden", false)
        .gt("starts_at", from.toISOString())
        .lt("starts_at", until.toISOString())
        .order("starts_at")
        .limit(1000);
      if (sessionsRead.error) {
        console.warn(`Rink Pulse: rink sessions unavailable (${sessionsRead.error.message})`);
        return { skates, sessions: [], sources: [], sessionsAvailable: false };
      }
      const sessions = ((sessionsRead.data ?? []) as Row[])
        .map(sessionWithRink)
        .filter((row): row is PulseSessionInput => Boolean(row) && (!region || row!.rink.region.toUpperCase() === region.toUpperCase()));
      const sourcesRead = await supabase.from("rink_sources").select("*");
      const sources = sourcesRead.error ? [] : ((sourcesRead.data ?? []) as Row[]).map(rinkSourceFrom);
      return { skates, sessions, sources, sessionsAvailable: true };
    },

    async createSubPost(captainId, fields) {
      const { data, error } = await supabase
        .from("skates")
        .insert({
          captain_id: captainId,
          group_id: null,
          rink_id: fields.rinkId,
          title: fields.title,
          starts_at: fields.startsAt,
          ends_at: fields.endsAt,
          price_cents: fields.priceCents,
          total_spots: fields.totalSpots,
          goalie_spots: fields.goalieSpots,
          goalie_price_cents: fields.goaliePriceCents,
          goalie_price_mode: fields.goaliePriceMode,
          skill_level: fields.skillLevel,
          notes: fields.notes,
          open_to_public: fields.openToPublic,
          open_goalies_to_public: fields.openGoaliesToPublic,
          kind: "sub",
        })
        .select("*")
        .single();
      if (error) {
        if (/kind|total_spots/i.test(error.message)) {
          throw new RepoError("League subs need a database update first. Ask the Open Skate admin to run the Rink Pulse migration.");
        }
        throw new RepoError(error.message);
      }
      return skateFrom(data as Row);
    },

    async listRinkSources() {
      const { data, error } = await supabase.from("rink_sources").select("*");
      if (error) return [];
      return ((data ?? []) as Row[]).map(rinkSourceFrom);
    },

    async listRinkSessionsAdmin({ from, days }) {
      const service = adminOrThrow(admin);
      const { data, error } = await service
        .from("rink_sessions")
        .select("*, rinks(*)")
        .gt("starts_at", from.toISOString())
        .lt("starts_at", new Date(from.getTime() + days * DAY_MS).toISOString())
        .order("starts_at")
        .limit(2000);
      if (error) throw new RepoError(`Rink sessions are not set up yet (${error.message}). Run the Rink Pulse migration.`);
      return ((data ?? []) as Row[]).map(sessionWithRink).filter((row): row is PulseSessionInput => Boolean(row));
    },

    async saveScrapeRun(input) {
      const service = adminOrThrow(admin);
      const sourcePatch: Row = {
        rink_id: input.rinkId,
        last_run_at: input.ranAt,
        last_status: input.status,
        last_error: input.error?.slice(0, 500) ?? null,
        updated_at: input.ranAt,
      };
      if (input.status === "ok" && input.sessions) sourcePatch.last_count = input.sessions.length;
      const sourceWrite = await service.from("rink_sources").upsert(sourcePatch, { onConflict: "rink_id" });
      if (sourceWrite.error) throw new RepoError(sourceWrite.error.message);
      if (input.status !== "ok" || !input.sessions) return { upserted: 0, removed: 0 };
      const { data: existingRows, error: existingError } = await service
        .from("rink_sessions")
        .select("*")
        .eq("rink_id", input.rinkId)
        .eq("source", "scrape")
        .gte("starts_at", input.window.from)
        .lte("starts_at", input.window.to);
      if (existingError) throw new RepoError(existingError.message);
      const plan = planScrapeMerge(((existingRows ?? []) as Row[]).map(rinkSessionFrom), input);
      for (let i = 0; i < plan.upserts.length; i += 200) {
        // hidden and created_at are left out, so an admin's hide survives reruns.
        const chunk = plan.upserts.slice(i, i + 200).map((row) => ({
          rink_id: row.rinkId,
          kind: row.kind,
          title: row.title,
          starts_at: row.startsAt,
          ends_at: row.endsAt,
          price_text: row.priceText,
          source: row.source,
          source_url: row.sourceUrl,
          external_key: row.externalKey,
          last_seen_at: row.lastSeenAt,
        }));
        const write = await service.from("rink_sessions").upsert(chunk, { onConflict: "rink_id,external_key" });
        if (write.error) throw new RepoError(write.error.message);
      }
      if (plan.removeIds.length) {
        const removed = await service.from("rink_sessions").delete().in("id", plan.removeIds);
        if (removed.error) throw new RepoError(removed.error.message);
      }
      if (input.iceSlots) {
        // Ice for rent is a separate table; a problem there never fails the rink's session run.
        try {
          const { data: iceRows, error: iceError } = await service
            .from("ice_slots")
            .select("*")
            .eq("rink_id", input.rinkId)
            .eq("source", "scrape")
            .gte("starts_at", input.window.from)
            .lte("starts_at", input.window.to);
          if (iceError) throw new Error(iceError.message);
          const ice = planIceMerge(((iceRows ?? []) as Row[]).map(iceSlotFrom), { rinkId: input.rinkId, slots: input.iceSlots, sourceUrl: input.sourceUrl, window: input.window, ranAt: input.ranAt });
          if (ice.upserts.length) {
            // status is left out, so new rows default to open and an admin's booked/hidden survives.
            const write = await service.from("ice_slots").upsert(
              ice.upserts.map((row) => ({
                rink_id: row.rinkId,
                starts_at: row.startsAt,
                ends_at: row.endsAt,
                price_text: row.priceText,
                notes: row.notes,
                source: row.source,
                source_url: row.sourceUrl,
                external_key: row.externalKey,
                last_seen_at: row.lastSeenAt,
              })),
              { onConflict: "rink_id,external_key" },
            );
            if (write.error) throw new Error(write.error.message);
          }
          if (ice.removeIds.length) {
            const gone = await service.from("ice_slots").delete().in("id", ice.removeIds);
            if (gone.error) throw new Error(gone.error.message);
          }
        } catch (error) {
          console.warn(`Ice slots not saved for ${input.rinkId}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      return { upserted: plan.upserts.length, removed: plan.removeIds.length };
    },

    async setRinkSourceEnabled(rinkId, enabled) {
      const service = adminOrThrow(admin);
      const { error } = await service
        .from("rink_sources")
        .upsert({ rink_id: rinkId, enabled, updated_at: new Date().toISOString() }, { onConflict: "rink_id" });
      if (error) throw new RepoError(error.message);
    },

    async createManualSessions(input) {
      const service = adminOrThrow(admin);
      const rows = manualRowsOrThrow(input);
      const { data, error } = await service
        .from("rink_sessions")
        .insert(
          rows.map((row) => ({
            rink_id: row.rinkId,
            kind: row.kind,
            title: row.title,
            starts_at: row.startsAt,
            ends_at: row.endsAt,
            price_text: row.priceText,
            source: "manual",
            source_url: row.sourceUrl,
            external_key: row.externalKey,
            hidden: false,
            last_seen_at: row.lastSeenAt,
          })),
        )
        .select("*");
      if (error) throw new RepoError(error.message);
      return ((data ?? []) as Row[]).map(rinkSessionFrom);
    },

    async setRinkSessionHidden(id, hidden) {
      const service = adminOrThrow(admin);
      const { error } = await service.from("rink_sessions").update({ hidden }).eq("id", id);
      if (error) throw new RepoError(error.message);
    },

    async deleteManualSession(id) {
      const service = adminOrThrow(admin);
      const { data, error } = await service.from("rink_sessions").select("source").eq("id", id).maybeSingle();
      if (error) throw new RepoError(error.message);
      if (!data) return;
      if ((data as Row).source !== "manual") throw new RepoError("Hide scraped sessions instead. The next run would add them back.");
      const removed = await service.from("rink_sessions").delete().eq("id", id);
      if (removed.error) throw new RepoError(removed.error.message);
    },

    async listIceSlots({ from, days, rinkId }) {
      let query = supabase
        .from("ice_slots")
        .select("*, rinks(*)")
        .eq("status", "open")
        .gt("starts_at", from.toISOString())
        .lt("starts_at", new Date(from.getTime() + days * DAY_MS).toISOString())
        .order("starts_at")
        .limit(500);
      if (rinkId) query = query.eq("rink_id", rinkId);
      const { data, error } = await query;
      if (error) {
        console.warn(`Ice for rent unavailable (${error.message})`);
        return { slots: [], available: false };
      }
      return { slots: ((data ?? []) as Row[]).map(iceWithRink).filter((row): row is IceSlotWithRink => row !== null), available: true };
    },

    async listIceSlotsAdmin({ from, days }) {
      const service = adminOrThrow(admin);
      const { data, error } = await service
        .from("ice_slots")
        .select("*, rinks(*)")
        .gt("starts_at", from.toISOString())
        .lt("starts_at", new Date(from.getTime() + days * DAY_MS).toISOString())
        .order("starts_at")
        .limit(1000);
      if (error) throw new RepoError(`Ice for rent is not set up yet (${error.message}). Run the ice migration.`);
      return ((data ?? []) as Row[]).map(iceWithRink).filter((row): row is IceSlotWithRink => row !== null);
    },

    async createIceSlot(row) {
      const service = adminOrThrow(admin);
      const { data, error } = await service
        .from("ice_slots")
        .insert({
          rink_id: row.rinkId,
          starts_at: row.startsAt,
          ends_at: row.endsAt,
          price_text: row.priceText,
          contact_name: row.contactName,
          contact: row.contact,
          notes: row.notes,
          status: row.status,
          source: row.source,
          source_url: row.sourceUrl,
          external_key: row.externalKey,
          last_seen_at: row.lastSeenAt,
        })
        .select("*, rinks(*)")
        .single();
      if (error) throw new RepoError(/ice_slots/.test(error.message) ? "Ice for rent isn't switched on yet. Try again later." : error.message);
      const created = iceWithRink(data as Row);
      if (!created) throw new RepoError("Pick the rink.");
      return created;
    },

    async countPendingIceSlots() {
      const service = adminOrThrow(admin);
      const { count, error } = await service
        .from("ice_slots")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending")
        .gt("starts_at", new Date().toISOString());
      return error ? 0 : count ?? 0;
    },

    async setIceSlotStatus(id, status) {
      const service = adminOrThrow(admin);
      const { error } = await service.from("ice_slots").update({ status }).eq("id", id);
      if (error) throw new RepoError(error.message);
    },

    async deleteIceSlot(id) {
      const service = adminOrThrow(admin);
      const { error } = await service.from("ice_slots").delete().eq("id", id);
      if (error) throw new RepoError(error.message);
    },
  };

  async function thisGetRoster(id: string): Promise<RosterEntry> {
    const { data, error } = await supabase.from("skate_roster").select("*").eq("id", id).maybeSingle();
    must(data, error);
    if (!data) throw new RepoError("That player is not on the roster.");
    return rosterFrom(data as Row);
  }
}

async function loadSkate(client: SupabaseClient, id: string): Promise<Skate> {
  const { data, error } = await client.from("skates").select("*").eq("id", id).maybeSingle();
  if (error || !data) throw new RepoError(error?.message ?? "That skate is missing.");
  return skateFrom(data as Row);
}

async function loadRink(client: SupabaseClient, id: string): Promise<Rink> {
  const { data, error } = await client.from("rinks").select("*").eq("id", id).maybeSingle();
  if (error || !data) throw new RepoError(error?.message ?? "That rink is missing.");
  return rinkFrom(data as Row);
}

async function loadProfile(client: SupabaseClient, id: string): Promise<Profile> {
  const { data, error } = await client.from("profiles").select("*").eq("id", id).maybeSingle();
  if (error || !data) throw new RepoError(error?.message ?? "That account is missing.");
  return profileFrom(data as Row);
}

function chargeFrom(row: Row) {
  return {
    id: String(row.id),
    captainId: String(row.captain_id),
    contactId: (row.contact_id as string | null) ?? null,
    rosterId: (row.roster_id as string | null) ?? null,
    skateId: String(row.skate_id),
    amountCents: Number(row.amount_cents ?? 0),
    status: row.status as "unpaid" | "paid" | "waived" | "void",
    paymentMethod: parsePaymentMethod(row.payment_method),
    paidAt: (row.paid_at as string | null) ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function chargeSkateLabel(row: Row): PlayerDue["skates"][number] {
  const skate = (row.skates ?? {}) as Row;
  const rink = (skate.rinks ?? {}) as Row;
  const when = skate.starts_at ? formatWhenShort(String(skate.starts_at)) : "Skate";
  return {
    skateId: String(row.skate_id),
    label: `${when} ${String(rink.name ?? skate.title ?? "")}`.trim(),
    amountCents: Number(row.amount_cents ?? 0),
  };
}

async function ensureRosterContact(client: SupabaseClient, roster: RosterEntry, captainId: string): Promise<string | null> {
  if (roster.contactId) return roster.contactId;
  const phone = roster.phone;
  const email = roster.email?.toLowerCase() ?? null;
  let contactId: string | null = null;
  if (phone) {
    const { data } = await client.from("contacts").select("id").eq("captain_id", captainId).eq("phone", phone).limit(1).maybeSingle();
    if (data) contactId = String((data as Row).id);
  }
  if (!contactId && email) {
    const { data } = await client.from("contacts").select("id").eq("captain_id", captainId).ilike("email", email).limit(1).maybeSingle();
    if (data) contactId = String((data as Row).id);
  }
  if (!contactId) {
    const inserted = await client
      .from("contacts")
      .insert({
        captain_id: captainId,
        full_name: roster.fullName,
        email,
        phone,
        is_goalie: roster.role === "goalie",
        unsubscribe_token: newToken(),
      })
      .select("id")
      .single();
    if (inserted.error || !inserted.data) return null;
    contactId = String((inserted.data as Row).id);
  }
  await client.from("skate_roster").update({ contact_id: contactId }).eq("id", roster.id);
  return contactId;
}

async function syncRosterCharge(client: SupabaseClient, rosterId: string) {
  try {
    const { data, error } = await client.from("skate_roster").select("*").eq("id", rosterId).maybeSingle();
    if (error || !data) return;
    const roster = rosterFrom(data as Row);
    const skate = await loadSkate(client, roster.skateId);
    const contactId = await ensureRosterContact(client, roster, skate.captainId);
    const decision = chargeDecision({
      rosterStatus: roster.status,
      paymentStatus: roster.paymentStatus,
      paymentMethod: roster.paymentMethod,
      priceCents: priceForRole(skate, roster.role),
      skateStartsAt: skate.startsAt,
    });
    const { data: existingRow } = await client.from("charges").select("*").eq("roster_id", roster.id).maybeSingle();
    const existing = existingRow ? chargeFrom(existingRow as Row) : null;
    const stamp = new Date().toISOString();
    if (decision.action === "leave") return;
    if (decision.action === "void") {
      if (existing && existing.status !== "paid") {
        await client.from("charges").update({ status: "void", updated_at: stamp }).eq("id", existing.id);
      }
      return;
    }
    const patch = {
      captain_id: skate.captainId,
      contact_id: contactId,
      roster_id: roster.id,
      skate_id: skate.id,
      amount_cents: decision.amountCents,
      status: decision.status,
      payment_method: decision.method,
      paid_at: decision.status === "paid" ? existing?.paidAt ?? stamp : null,
      updated_at: stamp,
    };
    if (existing?.status === "paid" && decision.status === "paid") {
      await client.from("charges").update({ payment_method: decision.method ?? existing.paymentMethod, contact_id: contactId }).eq("id", existing.id);
      return;
    }
    if (existing) {
      await client.from("charges").update(patch).eq("id", existing.id);
      return;
    }
    await client.from("charges").insert(patch);
  } catch (error) {
    console.error(error);
  }
}

async function applyChargeStatus(client: SupabaseClient, captainId: string, chargeId: string, status: "paid" | "waived" | "unpaid") {
  const { data, error } = await client.from("charges").select("*").eq("id", chargeId).eq("captain_id", captainId).maybeSingle();
  if (error || !data) throw new RepoError(error?.message ?? "That charge is gone.");
  const charge = chargeFrom(data as Row);
  const stamp = new Date().toISOString();
  const updated = await client
    .from("charges")
    .update({
      status,
      paid_at: status === "paid" ? stamp : null,
      updated_at: stamp,
    })
    .eq("id", charge.id);
  if (updated.error) throw new RepoError(updated.error.message);
  if (!charge.rosterId) return;
  const rosterPatch =
    status === "paid"
      ? { payment_status: "paid", updated_at: stamp }
      : status === "waived"
        ? { payment_status: "waived", payment_method: null, updated_at: stamp }
        : { payment_status: "unpaid", updated_at: stamp };
  await client.from("skate_roster").update(rosterPatch).eq("id", charge.rosterId);
}
