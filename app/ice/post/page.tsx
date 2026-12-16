import type { Metadata } from "next";
import Link from "next/link";
import { postIceSlot } from "@/app/ice/actions";
import { StateForm, SubmitButton } from "@/components/bits";
import { Wordmark } from "@/components/brand";
import { IceSlotFields } from "@/components/ice-slot-fields";
import { PublicNav } from "@/components/public-nav";
import { SiteFooter } from "@/components/site-footer";
import { getRepo } from "@/lib/repo";

export const metadata: Metadata = {
  title: "Post open ice",
  description: "Rinks: list ice you have open for rent. Teams and captains in Rhode Island see it on Open Skate.",
};

export default async function PostIcePage() {
  const repo = await getRepo();
  const rinks = await repo.listRinks();
  return (
    <div>
      <header className="ice-sheet text-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <Wordmark tone="light" />
          <PublicNav />
        </div>
        <div className="mx-auto max-w-3xl px-4 pb-6 pt-1">
          <h1 className="font-display text-4xl uppercase leading-none sm:text-5xl">Post open ice</h1>
          <p className="mt-2 max-w-xl text-sm text-white/80">
            For rinks with ice to rent. Teams and captains find it on the Ice for rent list and contact you directly to book. Free to post.
          </p>
        </div>
      </header>
      <main className="mx-auto grid max-w-3xl gap-4 px-4 py-5">
        <StateForm action={postIceSlot} className="grid gap-3 rounded-3xl bg-white p-4 ring-1 ring-line">
          <IceSlotFields rinks={rinks} />
          {/* Left empty by people; bots fill it. */}
          <div aria-hidden="true" className="hidden">
            <label htmlFor="website">Website</label>
            <input id="website" name="website" tabIndex={-1} autoComplete="off" />
          </div>
          <p className="text-xs text-slate-500">
            Open Skate checks each post before it goes live. Your contact shows publicly on the listing so teams can book. Bookings and payment are between you and the team.
          </p>
          <SubmitButton pendingLabel="Posting…">Post open ice</SubmitButton>
        </StateForm>
        <Link href="/ice" className="text-sm font-semibold text-glacier">
          ← Ice for rent
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}
