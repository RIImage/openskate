export type Role = "admin" | "captain";

export type SkillLevel = "A" | "B" | "C" | "D" | "Mixed";

export type RosterStatus = "in" | "out" | "pending";

/** Goalies hold their own spots and can skate at a different price. */
export type PlayerRole = "skater" | "goalie";

/** How a skate prices its goalie spots. */
export type GoaliePriceMode = "free" | "same" | "custom";

export type TeamSide = "light" | "dark";

/** "season": paid up front for the season. No charge per skate, nothing owed. */
export type PaymentStatus = "unpaid" | "pending" | "paid" | "refunded" | "waived" | "season";

export type ChargeStatus = "unpaid" | "paid" | "waived" | "void";

/** Cash is collected at the rink. App is Venmo. Stripe stays off. */
export type PaymentMethod = "cash" | "app";

export type JoinStatus = "pending" | "approved" | "declined";

export type SkateStatus = "scheduled" | "cancelled" | "completed";

/** "pickup": a captain's own skate. "sub": a league team asking for subs for one game. */
export type SkateKind = "pickup" | "sub";

export type NotifyChannel = "email" | "sms" | "push";

export type NotifyStatus = "sent" | "failed" | "skipped" | "mock_sent" | "opted_out";

export type Profile = {
  id: string;
  role: Role;
  fullName: string;
  email: string;
  username: string | null;
  inviteToken: string | null;
  active: boolean;
  phone: string | null;
  emailOptOut: boolean;
  unsubscribeToken: string;
  paymentInstructions: string | null;
  createdAt: string;
};

export type Rink = {
  id: string;
  name: string;
  address: string;
  city: string;
  region: string;
  lat: number;
  lng: number;
  createdBy: string | null;
};

export type Group = {
  id: string;
  captainId: string;
  name: string;
  weeklyReminderEnabled: boolean;
  createdAt: string;
};

export type Contact = {
  id: string;
  captainId: string;
  groupId: string | null;
  fullName: string;
  email: string | null;
  phone: string | null;
  isRegular: boolean;
  isGoalie: boolean;
  emailOptOut: boolean;
  unsubscribeToken: string;
  createdAt: string;
};

export type Skate = {
  id: string;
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
  paymentInstructions: string | null;
  /** Skater spots posted on the marketplace. */
  openToPublic: boolean;
  /** Goalie spots posted on the marketplace. */
  openGoaliesToPublic: boolean;
  status: SkateStatus;
  kind: SkateKind;
  createdAt: string;
};

/** A team the captain configured for one skate. The name and jersey color travel together. */
export type SkateTeam = {
  id: string;
  skateId: string;
  name: string;
  jerseyColor: string;
  sortOrder: number;
};

export type RosterEntry = {
  id: string;
  skateId: string;
  contactId: string | null;
  guestSkaterId: string | null;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: RosterStatus;
  role: PlayerRole;
  /** Configured team for this skate. Null until the captain or skater picks one. */
  teamId: string | null;
  /** Legacy light/dark side, kept in sync when the team name maps to one. */
  team: TeamSide | null;
  /** Legacy color column, kept in sync with the chosen team's jersey color. */
  jerseyColor: string | null;
  isTeamCaptain: boolean;
  paymentMethod: PaymentMethod | null;
  paymentStatus: PaymentStatus;
  confirmToken: string;
  emailOptOut: boolean;
  unsubscribeToken: string;
  createdAt: string;
  updatedAt: string;
};

export type GuestSkater = {
  id: string;
  email: string | null;
  fullName: string;
  phone: string | null;
  emailOptOut: boolean;
  unsubscribeToken: string;
  createdAt: string;
};

export type JoinRequest = {
  id: string;
  skateId: string;
  guestSkaterId: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  paymentMethod: PaymentMethod | null;
  teamId: string | null;
  role: PlayerRole;
  status: JoinStatus;
  seenAt: string | null;
  viewToken: string;
  createdAt: string;
};

export type Payment = {
  id: string;
  skateId: string;
  rosterId: string | null;
  joinRequestId: string | null;
  guestSkaterId: string | null;
  stripeCheckoutSessionId: string | null;
  stripePaymentIntentId: string | null;
  amountCents: number;
  applicationFeeCents: number;
  currency: string;
  status: "pending" | "paid" | "failed" | "refunded";
  captainStripeAccountId: string | null;
  createdAt: string;
};

export type ConnectAccount = {
  id: string;
  captainId: string;
  stripeAccountId: string;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  createdAt: string;
  updatedAt: string;
};

export type SmsDirection = "inbound" | "outbound";

export type SmsMessage = {
  id: string;
  direction: SmsDirection;
  fromPhone: string | null;
  toPhone: string | null;
  body: string;
  twilioSid: string | null;
  status: string;
  skateId: string | null;
  rosterId: string | null;
  contactId: string | null;
  joinRequestId: string | null;
  error: string | null;
  createdAt: string;
};

/** Last outbound text the captain should see for one roster row. */
export type SmsRosterStatus = {
  rosterId: string;
  status: string;
  error: string | null;
};

export type Charge = {
  id: string;
  captainId: string;
  contactId: string | null;
  rosterId: string | null;
  skateId: string;
  amountCents: number;
  status: ChargeStatus;
  paymentMethod: PaymentMethod | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PaymentReminder = {
  id: string;
  captainId: string;
  contactId: string;
  channel: string;
  sentAt: string;
};

export type NotificationLog = {
  id: string;
  channel: NotifyChannel;
  template: string;
  recipient: string;
  status: NotifyStatus;
  provider: string | null;
  providerId: string | null;
  error: string | null;
  subject: string | null;
  skateId: string | null;
  rosterId: string | null;
  contactId: string | null;
  groupId: string | null;
  metadata: Record<string, string> | null;
  createdAt: string;
};

export type SkateCard = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  priceCents: number;
  totalSpots: number;
  spotsRemaining: number;
  goalieSpots: number;
  goalieSpotsRemaining: number;
  goaliePriceCents: number;
  goaliePriceMode: GoaliePriceMode;
  skillLevel: SkillLevel;
  notes: string | null;
  openToPublic: boolean;
  openGoaliesToPublic: boolean;
  status: SkateStatus;
  rinkId: string;
  rinkName: string;
  rinkAddress: string;
  rinkCity: string;
  rinkRegion: string;
  lat: number;
  lng: number;
  captainId: string;
  captainName: string;
  distanceMiles: number;
  kind: SkateKind;
};

/** Public ice a rink runs itself. */
export type RinkSessionKind = "open_hockey" | "stick_puck" | "public_skate" | "other";

export type RinkSession = {
  id: string;
  rinkId: string;
  kind: RinkSessionKind;
  title: string;
  startsAt: string;
  endsAt: string | null;
  priceText: string | null;
  source: "scrape" | "manual";
  sourceUrl: string | null;
  externalKey: string;
  hidden: boolean;
  lastSeenAt: string;
  createdAt: string;
};

/** How the last scrape of one rink went. Feed URLs and parsers live in shared/rink-scrapers/sources.ts. */
export type RinkSource = {
  rinkId: string;
  enabled: boolean;
  lastRunAt: string | null;
  lastStatus: "ok" | "error" | "blocked" | "skipped" | null;
  lastError: string | null;
  lastCount: number | null;
};

export const SKILL_LEVELS: SkillLevel[] = ["A", "B", "C", "D", "Mixed"];

export const RADIUS_OPTIONS = [10, 25, 40, 75, 120] as const;

export type IceSlotStatus = "pending" | "open" | "booked" | "hidden";
export type IceSlotSource = "posted" | "admin" | "scrape";

/** Rentable ice a rink has open (not public skating). */
export type IceSlot = {
  id: string;
  rinkId: string;
  startsAt: string;
  endsAt: string | null;
  priceText: string | null;
  contactName: string | null;
  /** Phone, email or booking link. */
  contact: string | null;
  notes: string | null;
  status: IceSlotStatus;
  source: IceSlotSource;
  sourceUrl: string | null;
  /** Feed key for scraped slots; null for posted ones. */
  externalKey: string | null;
  lastSeenAt: string | null;
  createdAt: string;
};
