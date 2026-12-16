import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { addIceSlotAdmin, deleteIceSlotAction, setIceSlotStatusAction } from "@/app/ice/actions";
import { Notice } from "@/components/brand";
import { StateForm, SubmitButton } from "@/components/bits";
import { IceSlotFields } from "@/components/ice-slot-fields";
import { Pill } from "@/components/ui/badge";
import { getRepo, RepoError } from "@/lib/repo";
import { one } from "@/lib/query";
import type { IceSlotWithRink } from "@/shared/ice";
import { timeRange } from "@/shared/pulse";
import { formatWhenShort } from "@/shared/time";
import type { IceSlotStatus } from "@/shared/types";

export const metadata: Metadata = { title: "Ice for rent" };

const TONE: Record<IceSlotStatus, "good" | "warn" | "out" | "ice"> = { open: "good", pending: "warn", booked: "ice", hidden: "out" };
const LABEL: Record<IceSlotStatus, string> = { open: "Live", pending: "Needs review", booked: "Booked", hidden: "Hidden" };

function StatusButton({ id, status, label, variant = "outline" }: { id: string; status: IceSlotStatus; label: string; variant?: "outline" | "good" | "puck" }) {
  return (
    <form action={setIceSlotStatusAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <SubmitButton size="sm" variant={variant} pendingLabel="Saving…">
        {label}
      </SubmitButton>
    </form>
  );
}

function SlotRow({ slot }: { slot: IceSlotWithRink }) {
  return (
    <li className="grid gap-2 rounded-2xl bg-white p-3 ring-1 ring-line" data-admin-ice={slot.status}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">
          {slot.rink.name} · {formatWhenShort(slot.startsAt)} ({timeRange(slot.startsAt, slot.endsAt)})
        </span>
        <Pill tone={TONE[slot.status]}>{LABEL[slot.status]}</Pill>
      </div>
      <p className="text-sm text-slate-600">
        {[slot.priceText, slot.contactName, slot.contact].filter(Boolean).join(" · ") || "No contact"}
        {slot.source === "scrape" ? " · from the rink's calendar" : slot.source === "posted" ? " · posted by the rink" : " · added by admin"}
      </p>
      {slot.notes ? <p className="text-sm">{slot.notes}</p> : null}
      <div className="flex flex-wrap gap-2">
        {slot.status === "pending" ? <StatusButton id={slot.id} status="open" label="Approve" variant="good" /> : null}
        {slot.status === "open" ? <StatusButton id={slot.id} status="booked" label="Mark booked" /> : null}
        {slot.status === "open" ? <StatusButton id={slot.id} status="hidden" label="Hide" /> : null}
        {slot.status === "booked" || slot.status === "hidden" ? <StatusButton id={slot.id} status="open" label="Put back live" /> : null}
        {slot.source !== "scrape" ? (
          <form action={deleteIceSlotAction}>
            <input type="hidden" name="id" value={slot.id} />
            <SubmitButton size="sm" variant="puck" pendingLabel="Deleting…">
              {slot.status === "pending" ? "Reject" : "Delete"}
            </SubmitButton>
          </form>
        ) : null}
      </div>
    </li>
  );
}

export default async function AdminIcePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const notice = one((await searchParams).notice);
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || profile.role !== "admin") redirect("/admin");
  const rinks = await repo.listRinks();
  let slots: IceSlotWithRink[] = [];
  let setupError: string | null = null;
  try {
    slots = await repo.listIceSlotsAdmin({ from: new Date(), days: 120 });
  } catch (error) {
    setupError = error instanceof RepoError ? error.message : "Ice slots could not be loaded.";
  }
  const pending = slots.filter((slot) => slot.status === "pending");
  const rest = slots.filter((slot) => slot.status !== "pending");

  return (
    <main className="mx-auto grid w-full min-w-0 max-w-3xl gap-5 overflow-x-clip px-4 py-6">
      <div>
        <Link href="/admin" className="text-sm font-semibold text-glacier">
          ← Admin
        </Link>
        <h1 className="font-display text-5xl uppercase leading-none">Ice for rent</h1>
        <p className="mt-1 text-sm text-slate-600">
          Rinks post at{" "}
          <Link href="/ice/post" className="font-semibold text-glacier">
            /ice/post
          </Link>
          . Posts wait here until you approve them. Live slots show on{" "}
          <Link href="/ice" className="font-semibold text-glacier">
            /ice
          </Link>
          .
        </p>
      </div>
      <Notice text={notice} />
      {setupError ? <p className="rounded-2xl bg-amber-50 px-3 py-3 text-sm text-amber-950">{setupError}</p> : null}
      <section className="grid gap-2">
        <h2 className="text-lg font-semibold">Needs review ({pending.length})</h2>
        {pending.length === 0 ? <p className="text-sm text-slate-500">Nothing waiting.</p> : <ul className="grid gap-2">{pending.map((slot) => <SlotRow key={slot.id} slot={slot} />)}</ul>}
      </section>
      <section className="grid gap-2">
        <h2 className="text-lg font-semibold">Add open ice</h2>
        <StateForm action={addIceSlotAdmin} className="grid gap-3 rounded-3xl bg-white p-4 ring-1 ring-line">
          <IceSlotFields rinks={rinks} />
          <SubmitButton pendingLabel="Adding…">Add and publish</SubmitButton>
        </StateForm>
      </section>
      <section className="grid gap-2">
        <h2 className="text-lg font-semibold">Upcoming ({rest.length})</h2>
        {rest.length === 0 ? <p className="text-sm text-slate-500">No upcoming slots.</p> : <ul className="grid gap-2">{rest.map((slot) => <SlotRow key={slot.id} slot={slot} />)}</ul>}
      </section>
    </main>
  );
}
