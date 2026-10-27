import Link from "next/link";
import { notFound } from "next/navigation";
import { requestJoin } from "@/app/actions";
import { Wordmark } from "@/components/brand";
import { StateForm, SubmitButton } from "@/components/bits";
import { PaymentChoice } from "@/components/payment-choice";
import { SkillBadge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/input";
import { getRepo } from "@/lib/repo";
import { formatMiles, formatUsd } from "@/shared/format";
import { EAST_GREENWICH } from "@/shared/geo";
import { formatWhen } from "@/shared/time";

export default async function SkatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const repo = await getRepo();
  const skate = await repo.getPublicSkate(id, EAST_GREENWICH);
  if (!skate) notFound();
  const full = skate.spotsRemaining <= 0;
  const map = `https://maps.google.com/?q=${skate.lat},${skate.lng}`;

  return (
    <div>
      <header className="border-b border-line bg-white px-4 py-4">
        <div className="mx-auto flex max-w-lg items-center justify-between">
          <Wordmark />
          <Link href="/" className="text-sm font-semibold text-glacier">
            All spots
          </Link>
        </div>
      </header>
      <main className="mx-auto grid max-w-lg gap-4 px-4 py-5">
        <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
          <div className="flex items-start justify-between gap-3">
            <p className="font-display text-4xl uppercase leading-none">{formatWhen(skate.startsAt)}</p>
            <SkillBadge level={skate.skillLevel} />
          </div>
          <h1 className="mt-3 text-2xl font-semibold">{skate.title}</h1>
          <p className="mt-1 text-slate-600">
            {skate.rinkName}
            <br />
            {skate.rinkAddress}
          </p>
          <p className="mt-2 text-sm text-slate-500">
            {formatMiles(skate.distanceMiles)} from East Greenwich · {skate.captainName}
          </p>
          <a className="mt-2 inline-block text-sm font-semibold text-glacier" href={map}>
            Open in maps
          </a>
          <div className="mt-4 flex gap-4 text-sm font-semibold">
            <span>{formatUsd(skate.priceCents)} per skater</span>
            <span>{full ? "Full" : `${skate.spotsRemaining} spots left`}</span>
          </div>
          {skate.notes ? <p className="mt-3 text-sm text-slate-700">{skate.notes}</p> : null}
        </div>
        <section className="rounded-3xl bg-white p-5 ring-1 ring-line">
          <h2 className="font-display text-3xl uppercase">Request a spot</h2>
          <p className="mt-1 text-sm text-slate-600">Name and email only. You&apos;ll get a link to track the request and pay if the captain says yes. No account.</p>
          {full ? (
            <p className="mt-4 rounded-2xl bg-amber-50 px-3 py-3 text-sm text-amber-950">This skate is full.</p>
          ) : (
            <StateForm action={requestJoin} className="mt-4 grid gap-3">
              <input type="hidden" name="skateId" value={skate.id} />
              <div className="grid gap-1">
                <Label htmlFor="fullName">Name</Label>
                <Input id="fullName" name="fullName" autoComplete="name" required />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" autoComplete="email" required />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="phone">Phone (optional)</Label>
                <Input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="(401) 555-0100" />
              </div>
              <PaymentChoice />
              <SubmitButton variant="puck" pendingLabel="Sending request…">
                Request this spot
              </SubmitButton>
            </StateForm>
          )}
        </section>
      </main>
    </div>
  );
}
