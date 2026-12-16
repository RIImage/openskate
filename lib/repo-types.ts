import type { LatLng } from "@/shared/geo";
import type {
  Charge,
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
  RosterEntry,
  RosterStatus,
  Skate,
  SkateCard,
  SkateStatus,
  SkateTeam,
  SkillLevel,
  GoaliePriceMode,
  PaymentMethod,
  PlayerRole,
  RinkSession,
  RinkSessionKind,
  RinkSource,
} from "@/shared/types";
import type { PulseSessionInput } from "@/shared/pulse";
import type { ClassifiedSession } from "@/shared/rink-scrapers";
import type { SubPostFields } from "@/shared/subs";
import type { IceSlotRow, IceSlotWithRink, ScrapedIceSlot } from "@/shared/ice";

export class RepoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RepoError";
  }
}

export type SkateWithRink = Skate & {
  rink: Rink;
  spotsRemaining: number;
  goalieSpotsRemaining: number;
  inCount: number;
  pendingCount: number;
};

export type JoinBundle = {
  request: JoinRequest;
  skate: Skate;
  rink: Rink;
  roster: RosterEntry | null;
  payment: Payment | null;
  captainName: string;
  paymentInstructions: string | null;
  team: SkateTeam | null;
};

export type PlayerBalance = {
  contactId: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  owedCents: number;
  unpaidCount: number;
  oldestUnpaidAt: string | null;
  lastRemindedAt: string | null;
  reminderCount: number;
};

export type ChargeDetail = Charge & {
  skateTitle: string;
  startsAt: string;
  rinkName: string;
};

export type PlayerDue = {
  priorCents: number;
  thisCents: number;
  totalCents: number;
  instructions: string | null;
  skates: Array<{ skateId: string; label: string; amountCents: number }>;
};

export type PaidClaim = {
  captainId: string;
  captainName: string;
  captainPhone: string | null;
  captainEmail: string;
  captainEmailOptOut: boolean;
  contactName: string;
  owedCents: number;
};

export type PendingInvite = {
  roster: RosterEntry;
  skate: Skate;
  rink: Rink;
};

export type ConfirmBundle = {
  entry: RosterEntry;
  skate: Skate;
  rink: Rink;
  captainName: string;
  paymentInstructions: string | null;
  team: SkateTeam | null;
  counts: { goaliesIn: number; goalieSpots: number; skatersIn: number; skaterSpots: number };
};

export type CreateCaptainInput = {
  fullName: string;
  email: string;
  username: string;
  password: string;
  phone: string;
};

export type CreateRinkInput = {
  name: string;
  address: string;
  city: string;
  region: string;
  lat: number;
  lng: number;
  createdBy: string | null;
};

export type CreateContactInput = {
  captainId: string;
  groupId: string | null;
  fullName: string;
  email: string | null;
  phone: string | null;
  isRegular: boolean;
  isGoalie: boolean;
};

export type CreateSkateInput = {
  captainId: string;
  groupId: string | null;
  rinkId: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  priceCents: number;
  totalSpots: number;
  goalieSpots: number;
  goaliePriceCents: number;
  goaliePriceMode: GoaliePriceMode;
  skillLevel: SkillLevel;
  notes: string | null;
  openToPublic: boolean;
  openGoaliesToPublic: boolean;
  addRegulars: boolean;
};

export type UpdateSkateInput = {
  title: string;
  startsAt: string;
  endsAt: string | null;
  rinkId: string;
  groupId: string | null;
  priceCents: number;
  totalSpots: number;
  goalieSpots: number;
  goaliePriceCents: number;
  goaliePriceMode: GoaliePriceMode;
  skillLevel: SkillLevel;
  notes: string | null;
  paymentInstructions: string | null;
  openToPublic: boolean;
  openGoaliesToPublic: boolean;
};

export type ManualRosterInput = {
  fullName: string;
  email: string | null;
  phone: string | null;
  role: PlayerRole;
};

export type JoinInput = {
  skateId: string;
  fullName: string;
  email: string;
  phone: string | null;
  paymentMethod: PaymentMethod | null;
  teamId: string | null;
  role: PlayerRole;
};

/** Everything the Rink Pulse needs, before it is merged and grouped (shared/pulse.ts). */
export type PulseData = {
  skates: SkateCard[];
  sessions: PulseSessionInput[];
  sources: RinkSource[];
  /** False when the rink session tables don't exist yet (migration not run): the feed shows captain posts only. */
  sessionsAvailable: boolean;
};

export type ScrapeRunInput = {
  rinkId: string;
  status: "ok" | "error" | "blocked" | "skipped";
  error: string | null;
  /** Null unless status is ok. */
  sessions: ClassifiedSession[] | null;
  /** Open rentable ice from the same feeds. Null when the rink's feeds can't carry it, or the run failed. */
  iceSlots?: ScrapedIceSlot[] | null;
  /** The schedule page skaters should check. */
  sourceUrl: string;
  window: { from: string; to: string };
  ranAt: string;
};

export type ManualSessionInput = {
  rinkId: string;
  kind: RinkSessionKind;
  title: string;
  startsAt: string;
  endsAt: string | null;
  priceText: string | null;
  sourceUrl: string | null;
  /** 1 = this date only. Up to 12 = the same time every week. */
  weeks: number;
};

export type Repo = {
  signIn(identifier: string, password: string): Promise<Profile | null>;
  signOut(): Promise<void>;
  currentProfile(): Promise<Profile | null>;
  listCaptains(): Promise<Profile[]>;
  staffById(id: string): Promise<Profile | null>;
  publicPaymentNote(skateId: string): Promise<string | null>;
  createCaptain(input: CreateCaptainInput): Promise<Profile>;
  resetCaptainPassword(id: string, password: string): Promise<Profile>;
  changeOwnPassword(currentPassword: string, newPassword: string): Promise<void>;
  setCaptainActive(id: string, active: boolean): Promise<Profile>;
  getCaptainBySlug(slug: string): Promise<Profile | null>;
  listRinks(): Promise<Rink[]>;
  createRink(input: CreateRinkInput): Promise<Rink>;
  listGroups(captainId: string): Promise<Group[]>;
  createGroup(captainId: string, name: string, weeklyReminderEnabled: boolean): Promise<Group>;
  setGroupReminder(groupId: string, captainId: string, enabled: boolean): Promise<Group>;
  getGroup(id: string): Promise<Group | null>;
  listReminderGroups(): Promise<Group[]>;
  listContacts(captainId: string): Promise<Contact[]>;
  createContact(input: CreateContactInput): Promise<Contact>;
  updateContact(input: {
    id: string;
    captainId: string;
    fullName: string;
    email: string | null;
    phone: string;
    isGoalie: boolean;
  }): Promise<Contact>;
  setContactRegular(id: string, captainId: string, isRegular: boolean): Promise<Contact>;
  setContactGoalie(id: string, captainId: string, isGoalie: boolean): Promise<Contact>;
  listOpenSkates(query: {
    origin: LatLng | null;
    miles: number | null;
    skill: string | null;
    region: string | null;
  }): Promise<SkateCard[]>;
  getPublicSkate(id: string, origin: LatLng): Promise<SkateCard | null>;
  listCaptainSkates(captainId: string): Promise<SkateWithRink[]>;
  listAllSkates(): Promise<Array<SkateWithRink & { captainName: string }>>;
  updateSkate(id: string, actorId: string, input: UpdateSkateInput): Promise<Skate>;
  deleteSkate(id: string, actorId: string): Promise<void>;
  updateAccountNameEmail(id: string, input: { fullName: string; email: string }): Promise<Profile>;
  getSkate(id: string): Promise<Skate | null>;
  getRink(id: string): Promise<Rink | null>;
  createSkate(input: CreateSkateInput): Promise<Skate>;
  copySkateNextWeek(id: string, actorId: string): Promise<Skate>;
  setSkatePublic(id: string, captainId: string, open: boolean): Promise<void>;
  setOpenGoalies(id: string, captainId: string, open: boolean): Promise<void>;
  setSkateGoalies(
    id: string,
    captainId: string,
    goalieSpots: number,
    goaliePriceCents: number,
    goaliePriceMode: GoaliePriceMode,
  ): Promise<void>;
  setSkateStatus(id: string, captainId: string, status: SkateStatus): Promise<void>;
  listRoster(skateId: string): Promise<RosterEntry[]>;
  listTeams(skateId: string): Promise<SkateTeam[]>;
  addSkateTeam(skateId: string, captainId: string, name: string, jerseyColor: string): Promise<SkateTeam>;
  renameSkateTeam(skateId: string, captainId: string, teamId: string, name: string, jerseyColor: string): Promise<SkateTeam>;
  removeSkateTeam(skateId: string, captainId: string, teamId: string): Promise<void>;
  addContactToRoster(skateId: string, captainId: string, contactId: string): Promise<RosterEntry>;
  addManualRoster(skateId: string, captainId: string, input: ManualRosterInput): Promise<RosterEntry>;
  setRosterStatus(id: string, captainId: string, status: RosterStatus): Promise<RosterEntry>;
  setRosterRole(id: string, captainId: string, role: PlayerRole): Promise<RosterEntry>;
  setRosterStatusByToken(token: string, status: RosterStatus, paymentMethod: PaymentMethod | null): Promise<RosterEntry>;
  setRosterPayment(id: string, captainId: string, status: "paid" | "unpaid" | "season"): Promise<RosterEntry>;
  setPaymentInstructions(captainId: string, text: string): Promise<Profile>;
  setCaptainPhone(captainId: string, phone: string): Promise<Profile>;
  setSkatePaymentInstructions(skateId: string, captainId: string, text: string): Promise<Skate>;
  setRosterAssignment(
    id: string,
    captainId: string,
    teamId: string | null,
    isTeamCaptain: boolean,
  ): Promise<{ entry: RosterEntry; changed: boolean; displaced: RosterEntry | null }>;
  getConfirmBundle(token: string): Promise<ConfirmBundle | null>;
  createJoinRequest(input: JoinInput): Promise<{ request: JoinRequest; created: boolean }>;
  listJoinRequests(captainId: string): Promise<Array<JoinRequest & { skateTitle: string }>>;
  markRequestsSeen(captainId: string): Promise<void>;
  getJoinBundle(token: string): Promise<JoinBundle | null>;
  setJoinStatus(
    id: string,
    captainId: string,
    status: "approved" | "declined",
    teamId: string | null,
    asRole: PlayerRole | null,
  ): Promise<{ request: JoinRequest; roster: RosterEntry | null }>;
  getConnect(captainId: string): Promise<ConnectAccount | null>;
  saveConnect(input: Omit<ConnectAccount, "id" | "createdAt" | "updatedAt">): Promise<ConnectAccount>;
  updateConnectFlags(
    stripeAccountId: string,
    flags: { chargesEnabled: boolean; payoutsEnabled: boolean; detailsSubmitted: boolean },
  ): Promise<void>;
  createPayment(input: {
    skateId: string;
    rosterId: string;
    joinRequestId: string | null;
    guestSkaterId: string | null;
    amountCents: number;
    applicationFeeCents: number;
    captainStripeAccountId: string | null;
  }): Promise<Payment>;
  attachCheckout(paymentId: string, sessionId: string): Promise<void>;
  getPayment(id: string): Promise<Payment | null>;
  markPaymentPaid(id: string, stripe?: { paymentIntentId?: string | null }): Promise<Payment | null>;
  markPaymentPaidBySession(sessionId: string, paymentIntentId?: string | null): Promise<Payment | null>;
  logNotification(entry: Omit<NotificationLog, "id" | "createdAt">): Promise<NotificationLog>;
  isSmsOptedOut(phone: string): Promise<boolean>;
  setSmsOptOut(phone: string, optedOut: boolean): Promise<void>;
  logSms(entry: Omit<SmsMessage, "id" | "createdAt">): Promise<{ message: SmsMessage; duplicate: boolean }>;
  updateSmsStatus(twilioSid: string, status: string, error: string | null): Promise<void>;
  latestSmsByRoster(skateId: string): Promise<SmsRosterStatus[]>;
  optedOutPhones(phones: string[]): Promise<string[]>;
  latestSmsTo(phone: string): Promise<SmsMessage | null>;
  latestPendingInvite(phone: string): Promise<PendingInvite | null>;
  applyInviteReply(rosterId: string, status: "in" | "out"): Promise<RosterEntry>;
  listNotifications(filter?: { skateId?: string; limit?: number }): Promise<NotificationLog[]>;
  hasWeeklyReminder(groupId: string, recipient: string, weekKey: string): Promise<boolean>;
  unsubscribe(token: string, optedOut: boolean): Promise<{ found: boolean; email: string | null }>;
  listGroupRegulars(groupId: string): Promise<Contact[]>;
  listGroupSkatesUpcoming(groupId: string, withinDays: number): Promise<Array<Skate & { rink: Rink }>>;
  findRosterForContact(skateId: string, contactId: string): Promise<RosterEntry | null>;
  getContact(id: string): Promise<Contact | null>;
  getGuest(id: string): Promise<GuestSkater | null>;
  listPlayerBalances(captainId: string): Promise<PlayerBalance[]>;
  outstandingCents(captainId: string): Promise<number>;
  listContactCharges(captainId: string, contactId: string): Promise<ChargeDetail[]>;
  setChargeStatus(captainId: string, chargeId: string, status: "paid" | "waived" | "unpaid"): Promise<void>;
  settleContactBalance(captainId: string, contactId: string, status: "paid" | "waived"): Promise<void>;
  dueForRoster(rosterId: string): Promise<PlayerDue>;
  recordPaymentReminder(captainId: string, contactId: string, channel: string): Promise<void>;
  paidClaimByPhone(phone: string): Promise<PaidClaim | null>;
  hasOutboundSms(phone: string): Promise<boolean>;
  // Rink Pulse
  listPulse(query: { region: string | null; from: Date; days: number }): Promise<PulseData>;
  createSubPost(captainId: string, fields: SubPostFields): Promise<Skate>;
  listRinkSources(): Promise<RinkSource[]>;
  /** Admin view: upcoming sessions, hidden ones included. */
  listRinkSessionsAdmin(query: { from: Date; days: number }): Promise<PulseSessionInput[]>;
  saveScrapeRun(input: ScrapeRunInput): Promise<{ upserted: number; removed: number }>;
  setRinkSourceEnabled(rinkId: string, enabled: boolean): Promise<void>;
  createManualSessions(input: ManualSessionInput): Promise<RinkSession[]>;
  setRinkSessionHidden(id: string, hidden: boolean): Promise<void>;
  deleteManualSession(id: string): Promise<void>;
  /** Texts counted toward a captain's monthly allowance, sent since `sinceIso`. */
  countCaptainSms(captainId: string, sinceIso: string): Promise<number>;
  /** Open ice for rent, soonest first. `available` is false before the ice migration runs. */
  listIceSlots(query: { from: Date; days: number; rinkId?: string | null }): Promise<{ slots: IceSlotWithRink[]; available: boolean }>;
  /** Admin view: every status, upcoming. */
  listIceSlotsAdmin(query: { from: Date; days: number }): Promise<IceSlotWithRink[]>;
  createIceSlot(row: IceSlotRow): Promise<IceSlotWithRink>;
  countPendingIceSlots(): Promise<number>;
  setIceSlotStatus(id: string, status: IceSlotRow["status"]): Promise<void>;
  deleteIceSlot(id: string): Promise<void>;
};
