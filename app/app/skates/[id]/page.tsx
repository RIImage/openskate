import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { addContactToRoster, addManualRoster, saveAssignment, sendInvites, setRosterStatus, setSkatePublic, setSkateStatus } from "@/app/actions";
import { Notice } from "@/components/brand";
import { RosterLive, SubmitButton } from "@/components/bits";
import { SkillBadge, Pill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";
import { formatUsd } from "@/shared/format";
import { spotsRemaining, teamLabel } from "@/shared/roster";
import { formatWhen } from "@/shared/time";
import type { RosterStatus } from "@/shared/types";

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
  if (!profile || profile.role !== "captain") redirect("/captains");
  const skate = await repo.getSkate(id);
  if (!skate || skate.captainId !== profile.id) notFound();
  const rink = await repo.getRink(skate.rinkId);
  if (!rink) notFound();
  const roster = await repo.listRoster(id);
  const contacts = await repo.listContacts(profile.id);
  const taken = new Set(roster.map((row) => row.contactId).filter(Boolean));
  const available = contacts.filter((contact) => !taken.has(contact.id));
  const remaining = spotsRemaining(skate.totalSpots, roster);

  return (
    <>
      <div>
        <p className="font-display text-4xl uppercase leading-none">{formatWhen(skate.startsAt)}</p>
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
          <Pill>{remaining} open</Pill>
          <Pill>{formatUsd(skate.priceCents)}</Pill>
        </div>
      </div>
      <Notice text={notice} />
      <RosterLive skateId={skate.id} />
      <div className="grid gap-2 sm:grid-cols-2">
        <form action={setSkatePublic}>
          <input type="hidden" name="skateId" value={skate.id} />
          <input type="hidden" name="open" value={skate.openToPublic ? "false" : "true"} />
          <SubmitButton variant={skate.openToPublic ? "outline" : "ice"} className="w-full" pendingLabel="Saving…">
            {skate.openToPublic ? "Hide from marketplace" : "Open remaining spots"}
          </SubmitButton>
        </form>
        <Button asChild variant="outline">
          <Link href={`/app/skates/${skate.id}/preview`}>Preview invite email</Link>
        </Button>
      </div>
      <form action={sendInvites}>
        <input type="hidden" name="skateId" value={skate.id} />
        <SubmitButton variant="puck" className="w-full" pendingLabel="Sending email…">
          Email confirm links
        </SubmitButton>
      </form>
      <p className="text-xs text-slate-500">
        Each player gets the time, rink address, team, jersey color, and a personal link to tap In or Out. Out players are skipped. Opted-out emails are skipped.
      </p>
      <ul className="grid gap-3">
        {roster.map((row) => (
          <li key={row.id} className="rounded-3xl bg-white p-4 ring-1 ring-line">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold">{row.fullName}</h2>
                <p className="text-xs text-slate-500">{row.email ?? "No email"}{row.emailOptOut ? " · unsubscribed" : ""}</p>
              </div>
              <Pill tone={row.paymentStatus === "paid" ? "good" : row.paymentStatus === "unpaid" ? "warn" : "ice"}>
                {row.paymentStatus}
              </Pill>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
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
            <form action={saveAssignment} className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2">
              <input type="hidden" name="rosterId" value={row.id} />
              <Select name="team" defaultValue={row.team ?? ""} aria-label={`Team for ${row.fullName}`}>
                <option value="">No team</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </Select>
              <Input name="jersey" aria-label={`Jersey for ${row.fullName}`} defaultValue={row.jerseyColor ?? ""} placeholder={teamLabel(row.team) ? "Jersey" : "Jersey color"} />
              <SubmitButton size="sm" variant="outline" pendingLabel="…">
                Save
              </SubmitButton>
            </form>
          </li>
        ))}
      </ul>
      {roster.length === 0 ? <p className="rounded-3xl bg-white p-4 text-sm text-slate-600 ring-1 ring-line">Nobody&apos;s on this skate yet. Add a contact or type a name.</p> : null}
      <section className="grid gap-3 rounded-3xl bg-white p-4 ring-1 ring-line">
        <h2 className="font-semibold">Add a player</h2>
        {available.length > 0 ? (
          <form action={addContactToRoster} className="flex gap-2">
            <input type="hidden" name="skateId" value={skate.id} />
            <Select name="contactId" defaultValue={available[0]?.id} aria-label="Contact">
              {available.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {contact.fullName}
                </option>
              ))}
            </Select>
            <SubmitButton size="sm" pendingLabel="Adding…">
              Add
            </SubmitButton>
          </form>
        ) : null}
        <form action={addManualRoster} className="grid gap-2">
          <input type="hidden" name="skateId" value={skate.id} />
          <Input name="fullName" placeholder="Name" required />
          <Input name="email" type="email" placeholder="Email for the confirm link" />
          <Input name="phone" placeholder="Phone (optional)" />
          <SubmitButton variant="outline" pendingLabel="Adding…">
            Add to roster
          </SubmitButton>
        </form>
      </section>
      {skate.status === "scheduled" ? (
        <form action={setSkateStatus}>
          <input type="hidden" name="skateId" value={skate.id} />
          <input type="hidden" name="status" value="cancelled" />
          <SubmitButton variant="ghost" pendingLabel="Cancelling…">
            Cancel this skate
          </SubmitButton>
        </form>
      ) : (
        <p className="text-sm text-slate-500">This skate is {skate.status}.</p>
      )}
    </>
  );
}
