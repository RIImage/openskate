import { captainAllowance } from "@/lib/notify";
import { allowanceLine } from "@/shared/sms-allowance";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { addContactToRoster, addManualRoster, addSkateTeam, copySkateNextWeekAction, deleteSkateAction, removeSkateTeam, saveSkatePaymentInstructions, sendInvites, sendRosterLinkAction, sendSkateBlast, setOpenGoalies, setRosterPayment, setRosterRole, setRosterStatus, setSkateGoalies, setSkatePublic, setSkateStatus, setSubFilled } from "@/app/actions";
import { GoaliePriceChoice } from "@/components/goalie-price-choice";
import { AssignmentForm } from "@/components/assignment-form";
import { BlastComposer } from "@/components/blast-composer";
import { ConfirmAction } from "@/components/confirm-action";
import { TeamsBoard } from "@/components/teams-board";
import { Notice } from "@/components/brand";
import { CopyButton, RosterLive, SubmitButton } from "@/components/bits";
import { SkillBadge, Pill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, TextArea } from "@/components/ui/input";
import { readSkateChat } from "@/lib/chat";
import { SkateChat } from "@/components/skate-chat";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";
import { formatUsd } from "@/shared/format";
import { formatPhone } from "@/shared/phone";
import { smsIndicator, smsIndicatorLabel } from "@/shared/sms";
import { appUrl } from "@/lib/env";
import { paymentMethodLabel, paymentStatusLabel, paymentSummary } from "@/shared/payments";
import { assignmentLabel, goaliePriceLabel, goaliesConfirmed, goaliesNeeded, needGoalieLabel, priceForRole, skatersConfirmed, spotsRemaining, whosInPlainText } from "@/shared/roster";
import { addEasternDays, formatWhen } from "@/shared/time";
import type { RosterStatus } from "@/shared/types";
import { subNeedLine } from "@/shared/subs";

const statuses: RosterStatus[] = ["in", "out", "pending"];

export default async function RosterPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const notice = one((await searchParams).notice);
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) redirect("/captains");
  const skate = await repo.getSkate(id);
  if (!skate || (profile.role !== "admin" && skate.captainId !== profile.id)) notFound();
  const rink = await repo.getRink(skate.rinkId);
  if (!rink) notFound();
  const roster = await repo.listRoster(id);
  const teams = await repo.listTeams(id);
  const [smsRows, optedOut] = await Promise.all([
    repo.latestSmsByRoster(id),
    repo.optedOutPhones(roster.map((row) => row.phone).filter((phone): phone is string => Boolean(phone))),
  ]);
  const smsByRoster = new Map(smsRows.map((row) => [row.rosterId, row]));
  const opted = new Set(optedOut);
  const ownerId = skate.captainId;
  const contacts = await repo.listContacts(ownerId);
  const balances = await repo.listPlayerBalances(ownerId);
  const owedByContact = new Map(balances.map((player) => [player.contactId, player.owedCents]));
  const taken = new Set(roster.map((row) => row.contactId).filter(Boolean));
  const available = contacts.filter((contact) => !taken.has(contact.id));
  const remaining = spotsRemaining(skate.totalSpots, roster, "skater");
  const goaliesLeft = spotsRemaining(skate.goalieSpots, roster, "goalie");
  const subOpen = (skate.openToPublic && remaining > 0) || (skate.openGoaliesToPublic && goaliesLeft > 0);
  // Filled by approvals while still posted: reopening would change nothing, so point at the roster instead.
  const subFilledByRoster = !subOpen && (skate.openToPublic || skate.openGoaliesToPublic);
  const goaliesIn = goaliesConfirmed(roster);
  const skatersIn = skatersConfirmed(roster);
  const needed = goaliesNeeded(skate.goalieSpots, goaliesIn);
  const goalieRows = roster.filter((row) => row.role === "goalie");
  const skaterRows = roster.filter((row) => row.role !== "goalie");
  const chat = await readSkateChat({ skateId: id, token: null });
  const origin = await appUrl();
  const nextWeekLabel = formatWhen(addEasternDays(skate.startsAt, 7));
  const invitees = roster.filter((row) => row.status !== "out").length;
  const texts = await captainAllowance(skate.captainId);
  const whosIn = whosInPlainText({
    title: skate.title,
    whenLabel: formatWhen(skate.startsAt),
    rinkName: rink.name,
    teams: teams.map((team) => ({ id: team.id, label: assignmentLabel(team) ?? team.name })),
    players: roster
      .filter((row) => row.status === "in")
      .map((row) => ({ fullName: row.fullName, role: row.role, teamId: row.teamId })),
  });
  const money = paymentSummary(
    roster.map((row) => ({ ...row, amountCents: priceForRole(skate, row.role) })),
    skate.priceCents,
  );

  return (
    <>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-display text-4xl uppercase leading-none">{formatWhen(skate.startsAt)}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/app/skates/${skate.id}/builder`}>Team builder</Link>
            </Button>
            <CopyButton value={whosIn} label="Copy who's in" />
            <Link href={`/app/skates/${skate.id}/edit`} className="text-sm font-semibold text-glacier">
              Edit skate
            </Link>
          </div>
        </div>
        <div className="mt-2">
          <ConfirmAction
            action={copySkateNextWeekAction}
            fields={{ skateId: skate.id }}
            label="Repeat next week…"
            size="sm"
            question={
              <>
                <p className="font-semibold">Create a new skate for {nextWeekLabel}?</p>
                <p className="mt-1 text-slate-600">
                  Same rink, price, spots, and teams. Everyone on this roster is copied as Pending. Nobody is texted. If that skate already exists, it opens instead.
                </p>
              </>
            }
            confirmLabel="Yes, create next week"
            pendingLabel="Creating…"
          />
        </div>
        <div className="mt-2 flex items-start justify-between gap-3">
          <h1 className="text-xl font-semibold">{skate.title}</h1>
          <SkillBadge level={skate.skillLevel} />
        </div>
        <p className="text-sm text-slate-600">
          {rink.name}
          <br />
          {rink.address}, {rink.city}, {rink.region}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Pill tone="good">{roster.filter((row) => row.status === "in").length} in</Pill>
          <Pill tone="warn">{roster.filter((row) => row.status === "pending").length} pending</Pill>
          <Pill>{remaining} skater spots</Pill>
          {skate.goalieSpots > 0 ? <Pill tone="ice">{goaliesLeft} goalie spots</Pill> : null}
          <Pill>{formatUsd(skate.priceCents)}</Pill>
          {skate.goalieSpots > 0 ? <Pill>{goaliePriceLabel(skate)}</Pill> : null}
        </div>
      </div>
      <Notice text={notice} />
      {skate.kind === "sub" ? (
        <div className="rounded-3xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200" data-testid="sub-banner">
          <p className="font-semibold">
            League sub post · {subOpen ? subNeedLine({ openToPublic: skate.openToPublic, openGoaliesToPublic: skate.openGoaliesToPublic, spotsRemaining: remaining, goalieSpotsRemaining: goaliesLeft }) : "Filled"}
          </p>
          <p className="mt-1 text-sm">
            {subOpen
              ? "Showing on the Rink Pulse. Approve a request below to fill it. It comes down by itself when the game starts."
              : subFilledByRoster
                ? "Every spot is taken, so it's off the Rink Pulse. If a sub drops out, remove them below and it goes back up."
                : "Off the Rink Pulse. Reopen it if a sub drops out."}
          </p>
          {subFilledByRoster ? null : (
            <form action={setSubFilled} className="mt-2">
              <input type="hidden" name="skateId" value={skate.id} />
              <input type="hidden" name="filled" value={subOpen ? "true" : "false"} />
              <SubmitButton size="sm" variant={subOpen ? "puck" : "outline"} pendingLabel="Saving…">
                {subOpen ? "Mark filled" : "Reopen"}
              </SubmitButton>
            </form>
          )}
        </div>
      ) : null}
      <RosterLive skateId={skate.id} />
      <TeamsBoard
        skateId={skate.id}
        teams={teams}
        players={roster.map((row) => ({ id: row.id, fullName: row.fullName, role: row.role, status: row.status, teamId: row.teamId, isTeamCaptain: row.isTeamCaptain }))}
      />
      {chat.status === "ok" ? (
        <SkateChat skateId={skate.id} token={null} canDelete initialMessages={chat.messages} />
      ) : null}
      {needed > 0 ? (
        <div className="rounded-3xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200">
          <p className="font-semibold">{needGoalieLabel(needed)}</p>
          {skate.openGoaliesToPublic ? (
            <p className="mt-1 text-sm">Goalie spots are on the marketplace.</p>
          ) : (
            <form action={setOpenGoalies} className="mt-2">
              <input type="hidden" name="skateId" value={skate.id} />
              <input type="hidden" name="open" value="true" />
              <SubmitButton size="sm" variant="puck" pendingLabel="Posting…">
                Post goalie spot
              </SubmitButton>
            </form>
          )}
        </div>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-2">
        <form action={setSkatePublic}>
          <input type="hidden" name="skateId" value={skate.id} />
          <input type="hidden" name="open" value={skate.openToPublic ? "false" : "true"} />
          <SubmitButton variant={skate.openToPublic ? "outline" : "ice"} className="w-full" pendingLabel="Saving…">
            {skate.openToPublic ? "Hide skater spots" : "Open skater spots to marketplace"}
          </SubmitButton>
        </form>
        <form action={setOpenGoalies}>
          <input type="hidden" name="skateId" value={skate.id} />
          <input type="hidden" name="open" value={skate.openGoaliesToPublic ? "false" : "true"} />
          <SubmitButton variant={skate.openGoaliesToPublic ? "outline" : "ice"} className="w-full" pendingLabel="Saving…">
            {skate.openGoaliesToPublic ? "Hide goalie spots" : "Open goalie spots to marketplace"}
          </SubmitButton>
        </form>
        <Button asChild variant="outline" className="sm:col-span-2">
          <Link href={`/app/skates/${skate.id}/preview`}>Preview invite</Link>
        </Button>
      </div>
      <ConfirmAction
        action={sendInvites}
        fields={{ skateId: skate.id }}
        label="Text confirm links"
        variant="puck"
        className="w-full"
        question={<p>Text a confirm link to {invitees} player{invitees === 1 ? "" : "s"} who {invitees === 1 ? "is" : "are"} not marked Out? Players who already got one get it again.</p>}
        confirmLabel="Yes, text links"
        pendingLabel="Sending…"
      />
      <p className={`text-sm ${texts.remaining < invitees ? "font-semibold text-puck" : "text-slate-600"}`} data-testid="text-allowance">
        {allowanceLine(texts)}
        {texts.remaining < invitees ? " Not enough left to text everyone on this skate." : ""}
      </p>
      <p className="text-xs text-slate-500">
        Texts everyone on this skate who is not marked out, every time you press it, including players who already got a link. Opted-out numbers are skipped. A player with no mobile number gets email. Team, jersey, and roster changes do not text anyone. A failed text stays on the roster and does not stop this page.
      </p>
      <BlastComposer action={sendSkateBlast} skateId={skate.id} whosIn={whosIn} recipients={invitees} />
      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h2 className="font-semibold">Payments</h2>
        <p className="mt-1 text-sm">
          {money.paidCount} paid{money.seasonCount ? ` · ${money.seasonCount} season` : ""} · {money.cashDue} cash due · {money.appDue} Venmo due · {formatUsd(money.collectedCents)} collected
        </p>
        <p className="mt-1 text-xs text-slate-500">Mark paid when you get the cash or the app transfer. Paid for season means no charge for this skate, and it carries over when you repeat the skate next week. Stripe checkout stays off until you turn it on.</p>
        <form action={saveSkatePaymentInstructions} className="mt-3 grid gap-2">
          <input type="hidden" name="skateId" value={skate.id} />
          <TextArea name="instructions" defaultValue={skate.paymentInstructions ?? ""} placeholder="Venmo @handle for this skate. Leave blank to use your account handle." />
          <SubmitButton size="sm" variant="outline" pendingLabel="Saving…">
            Save skate instructions
          </SubmitButton>
        </form>
      </section>
      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h2 className="font-semibold">Goalies</h2>
        <p className="mt-1 text-sm text-slate-600">Goalie spots are separate from skaters. 0 price means they skate free. 0 spots turns goalies off.</p>
        <form action={setSkateGoalies} className="mt-3 grid gap-3">
          <input type="hidden" name="skateId" value={skate.id} />
          <div className="grid gap-1">
            <label className="text-sm font-semibold" htmlFor="goalieSpots">Goalie spots</label>
            <Input id="goalieSpots" name="goalieSpots" type="number" min={0} max={4} defaultValue={skate.goalieSpots} required />
          </div>
          <GoaliePriceChoice
            key={`${skate.goaliePriceMode}-${skate.goaliePriceCents}`}
            mode={skate.goaliePriceMode}
            customDollars={skate.goaliePriceCents % 100 === 0 ? String(skate.goaliePriceCents / 100) : (skate.goaliePriceCents / 100).toFixed(2)}
          />
          <SubmitButton size="sm" variant="outline" pendingLabel="Saving…">
            Save goalies
          </SubmitButton>
        </form>
      </section>
      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h2 className="font-semibold">Teams</h2>
        <p className="mt-1 text-sm text-slate-600">Each team is a name and a jersey color. Players pick one of these.</p>
        {teams.length === 0 ? <p className="mt-3 text-sm text-slate-500">No teams yet. Add White and Dark, or whatever this skate wears.</p> : null}
        <ul className="mt-3 grid gap-2">
          {teams.map((team) => {
            const players = roster.filter((row) => row.teamId === team.id && row.status !== "out");
            const captain = players.find((row) => row.isTeamCaptain);
            const goalies = players.filter((row) => row.role === "goalie");
            return (
              <li key={team.id} className="flex items-start justify-between gap-3 rounded-2xl bg-ice px-3 py-3">
                <div>
                  <p className="font-semibold">{assignmentLabel(team)}</p>
                  <p className="text-xs text-slate-600">
                    {captain ? `${captain.fullName} · captain` : "No team captain"} · {goalies.length ? `${goalies.map((row) => row.fullName).join(", ")} in net` : "No goalie"} · {players.length} player{players.length === 1 ? "" : "s"}
                  </p>
                </div>
                <form action={removeSkateTeam}>
                  <input type="hidden" name="skateId" value={skate.id} />
                  <input type="hidden" name="teamId" value={team.id} />
                  <SubmitButton size="sm" variant="ghost" pendingLabel="…">
                    Remove
                  </SubmitButton>
                </form>
              </li>
            );
          })}
        </ul>
        <form action={addSkateTeam} className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <input type="hidden" name="skateId" value={skate.id} />
          <div className="grid gap-1">
            <Label htmlFor="team-name">Team name</Label>
            <Input id="team-name" name="name" placeholder="White" required maxLength={40} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="jersey-color">Jersey color</Label>
            <Input id="jersey-color" name="jerseyColor" placeholder="White" required maxLength={40} />
          </div>
          <SubmitButton size="sm" variant="outline" pendingLabel="Adding…">
            Add team
          </SubmitButton>
        </form>
      </section>
      {(
        [
          { title: "Goalies", rows: goalieRows, count: `${goaliesIn}/${skate.goalieSpots}` },
          { title: "Skaters", rows: skaterRows, count: `${skatersIn}/${skate.totalSpots}` },
        ] as const
      ).map((section) => (
        <section key={section.title} className="grid gap-3">
          <h2 className="font-display text-3xl uppercase leading-none">
            {section.title} <span className="text-lg font-semibold normal-case text-slate-500">{section.count}</span>
          </h2>
          {section.rows.length === 0 ? <p className="text-sm text-slate-500">No {section.title.toLowerCase()} yet.</p> : null}
      <ul className="grid gap-4">
        {section.rows.map((row) => (
          <li key={row.id} className="rounded-3xl bg-white p-5 ring-1 ring-line">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{row.fullName}</h2>
                <p className="mt-1 text-base text-slate-600">
                  {row.phone ? formatPhone(row.phone) : "No mobile"}
                  {row.email ? ` · ${row.email}` : ""}
                  {row.emailOptOut ? " · email unsubscribed" : ""}
                </p>
                {smsIndicator({ optedOut: Boolean(row.phone && opted.has(row.phone)), status: smsByRoster.get(row.id)?.status }) === "failed" &&
                smsByRoster.get(row.id)?.error ? (
                  <p className="text-xs text-amber-800">{smsByRoster.get(row.id)?.error}</p>
                ) : null}
              </div>
              <div className="flex flex-wrap justify-end gap-1">
                {(() => {
                  const snap = smsByRoster.get(row.id);
                  const indicator = smsIndicator({ optedOut: Boolean(row.phone && opted.has(row.phone)), status: snap?.status });
                  if (!indicator) return null;
                  const tone = indicator === "failed" ? "warn" : indicator === "delivered" ? "good" : indicator === "opted_out" ? "out" : "ice";
                  return (
                    <Pill tone={tone}>
                      <span title={snap?.error ?? undefined}>{smsIndicatorLabel(indicator)}</span>
                    </Pill>
                  );
                })()}
                {row.contactId && (owedByContact.get(row.contactId) ?? 0) > 0 ? (
                  <Pill tone="warn">Owes {formatUsd(owedByContact.get(row.contactId) ?? 0)}</Pill>
                ) : null}
                {row.role === "goalie" ? <Pill tone="ice">Goalie</Pill> : null}
                {row.isTeamCaptain ? <Pill tone="good">Team captain</Pill> : null}
                {row.role === "goalie" && priceForRole(skate, "goalie") <= 0 ? (
                  <Pill tone="good">No charge</Pill>
                ) : (
                  <>
                    <Pill>{paymentMethodLabel(row.paymentMethod)}</Pill>
                    <Pill tone={row.paymentStatus === "paid" || row.paymentStatus === "season" ? "good" : row.paymentStatus === "unpaid" ? "warn" : "ice"}>
                      {paymentStatusLabel(row.paymentStatus)}
                    </Pill>
                  </>
                )}
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {statuses.map((status) => (
                <form key={status} action={setRosterStatus}>
                  <input type="hidden" name="skateId" value={skate.id} />
                  <input type="hidden" name="rosterId" value={row.id} />
                  <input type="hidden" name="status" value={status} />
                  <SubmitButton
                    size="sm"
                    className="w-full capitalize"
                    variant={row.status === status ? (status === "in" ? "good" : status === "out" ? "outline" : "ice") : "outline"}
                    pendingLabel="…"
                  >
                    {status}
                  </SubmitButton>
                </form>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              <form action={setRosterPayment}>
                <input type="hidden" name="skateId" value={skate.id} />
                <input type="hidden" name="rosterId" value={row.id} />
                <input type="hidden" name="paymentStatus" value="paid" />
                <SubmitButton size="sm" variant={row.paymentStatus === "paid" ? "good" : "outline"} pendingLabel="…">
                  Paid
                </SubmitButton>
              </form>
              <form action={setRosterPayment}>
                <input type="hidden" name="skateId" value={skate.id} />
                <input type="hidden" name="rosterId" value={row.id} />
                <input type="hidden" name="paymentStatus" value="unpaid" />
                <SubmitButton size="sm" variant={row.paymentStatus === "unpaid" ? "ice" : "outline"} pendingLabel="…">
                  Unpaid
                </SubmitButton>
              </form>
              <form action={setRosterPayment}>
                <input type="hidden" name="skateId" value={skate.id} />
                <input type="hidden" name="rosterId" value={row.id} />
                <input type="hidden" name="paymentStatus" value="season" />
                <SubmitButton size="sm" variant={row.paymentStatus === "season" ? "good" : "outline"} pendingLabel="…">
                  Paid for season
                </SubmitButton>
              </form>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <ConfirmAction
                action={sendRosterLinkAction}
                fields={{ skateId: skate.id, rosterId: row.id }}
                label="Text their link"
                size="sm"
                question={<p>Text {row.fullName} their personal skate link{row.phone ? ` at ${formatPhone(row.phone)}` : row.email ? ` by email` : ""}?</p>}
                confirmLabel="Yes, send it"
                pendingLabel="Sending…"
              />
              <CopyButton value={`${origin}/confirm/${row.confirmToken}`} label="Copy their link" />
            </div>
            <form action={setRosterRole} className="mt-3">
              <input type="hidden" name="skateId" value={skate.id} />
              <input type="hidden" name="rosterId" value={row.id} />
              <input type="hidden" name="role" value={row.role === "goalie" ? "skater" : "goalie"} />
              <SubmitButton size="sm" variant="outline" pendingLabel="…">
                {row.role === "goalie" ? "Make skater" : "Make goalie"}
              </SubmitButton>
            </form>
            <AssignmentForm
              skateId={skate.id}
              rosterId={row.id}
              fullName={row.fullName}
              teamId={row.teamId}
              isTeamCaptain={row.isTeamCaptain}
              teams={teams}
            />
          </li>
        ))}
      </ul>
        </section>
      ))}
      {roster.length === 0 ? <p className="rounded-3xl bg-white p-4 text-sm text-slate-600 ring-1 ring-line">Nobody&apos;s on this skate yet. Add a contact or type a name.</p> : null}
      <section className="grid gap-3 rounded-3xl bg-white p-4 ring-1 ring-line">
        <h2 className="font-semibold">Add a player</h2>
        {available.length > 0 ? (
          <form action={addContactToRoster} className="flex gap-2">
            <input type="hidden" name="skateId" value={skate.id} />
            <Select name="contactId" defaultValue={available[0]?.id} aria-label="Contact">
              {available.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {contact.fullName}{contact.isGoalie ? " · goalie" : ""}
                </option>
              ))}
            </Select>
            <SubmitButton size="sm" pendingLabel="Adding…">
              Add
            </SubmitButton>
          </form>
        ) : null}
        <form action={addManualRoster} className="grid gap-3">
          <input type="hidden" name="skateId" value={skate.id} />
          <div className="grid gap-1">
            <Label htmlFor="add-name">Name</Label>
            <Input id="add-name" name="fullName" autoComplete="name" required />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="add-phone">Mobile</Label>
            <Input id="add-phone" name="phone" type="tel" autoComplete="tel" placeholder="(401) 555-1234" required />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="add-email">Email (optional)</Label>
            <Input id="add-email" name="email" type="email" autoComplete="email" />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="add-role">Position</Label>
            <Select id="add-role" name="role" defaultValue="skater">
              <option value="skater">Skater</option>
              <option value="goalie">Goalie</option>
            </Select>
          </div>
          <SubmitButton variant="outline" pendingLabel="Adding…">
            Add to roster
          </SubmitButton>
        </form>
      </section>
      {skate.status === "scheduled" ? (
        <div className="flex flex-wrap gap-2">
          <ConfirmAction
            action={setSkateStatus}
            fields={{ skateId: skate.id, status: "cancelled" }}
            label="Cancel this skate…"
            variant="ghost"
            question={<p className="font-semibold">Cancel {formatWhen(skate.startsAt)}? This texts all {roster.length} player{roster.length === 1 ? "" : "s"} on the roster right away.</p>}
            confirmLabel="Yes, cancel and text everyone"
            pendingLabel="Cancelling…"
          />
          <form action={setSkateStatus}>
            <input type="hidden" name="skateId" value={skate.id} />
            <input type="hidden" name="status" value="completed" />
            <SubmitButton variant="outline" pendingLabel="Saving…">
              Mark complete
            </SubmitButton>
          </form>
          <p className="w-full text-xs text-slate-500">Canceling texts everyone on the roster, once. A player with no mobile number gets email. Marking complete does not text anyone.</p>
          <ConfirmAction
            action={deleteSkateAction}
            fields={{ skateId: skate.id }}
            label="Delete this skate…"
            variant="ghost"
            question={<p className="font-semibold">Delete this skate and its roster for good? This can&apos;t be undone. Nobody is texted.</p>}
            confirmLabel="Yes, delete it"
            pendingLabel="Deleting…"
          />
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <p className="w-full text-sm text-slate-500">This skate is {skate.status}.</p>
          <form action={setSkateStatus}>
            <input type="hidden" name="skateId" value={skate.id} />
            <input type="hidden" name="status" value="scheduled" />
            <SubmitButton variant="outline" pendingLabel="Saving…">
              Put back on the schedule
            </SubmitButton>
          </form>
          <ConfirmAction
            action={deleteSkateAction}
            fields={{ skateId: skate.id }}
            label="Delete this skate…"
            variant="ghost"
            question={<p className="font-semibold">Delete this skate and its roster for good? This can&apos;t be undone. Nobody is texted.</p>}
            confirmLabel="Yes, delete it"
            pendingLabel="Deleting…"
          />
          <p className="w-full text-xs text-slate-500">Putting it back does not text anyone.</p>
        </div>
      )}
    </>
  );
}
