import Link from "next/link";
import { notFound } from "next/navigation";
import { claimPaid, confirmChoice } from "@/app/actions";
import { Wordmark } from "@/components/brand";
import { Notice } from "@/components/brand";
import { PaymentChoice } from "@/components/payment-choice";
import { SubmitButton } from "@/components/bits";
import { Pill } from "@/components/ui/badge";
import { SkateChat } from "@/components/skate-chat";
import { TeamsBoard } from "@/components/teams-board";
import { readSkateChat } from "@/lib/chat";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";
import { paymentMethodLabel } from "@/shared/payments";
import { assignmentLabel, priceForRole, roleLabel, rosterStatusLabel } from "@/shared/roster";
import { formatUsd } from "@/shared/format";
import { formatWhen } from "@/shared/time";

export default async function ConfirmPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await params;
  const notice = one((await searchParams).notice);
  const repo = await getRepo();
  const bundle = await repo.getConfirmBundle(token);
  if (!bundle) notFound();
  const { entry, skate, rink, captainName, paymentInstructions, team, counts, board } = bundle;
  const season = entry.paymentStatus === "season";
  const price = season ? 0 : priceForRole(skate, entry.role);
  const due = await repo.dueForRoster(entry.id);
  const chat = await readSkateChat({ skateId: skate.id, token });
  const inNet = entry.role === "goalie";

  return (
    <main className="mx-auto grid min-h-screen max-w-lg gap-4 px-4 py-6">
      <Wordmark />
      <p className="font-display text-4xl uppercase leading-none">{formatWhen(skate.startsAt)}</p>
      <h1 className="text-2xl font-semibold">{skate.title}</h1>
      <p className="text-slate-600">
        {rink.name}
        <br />
        {rink.address}, {rink.city}, {rink.region}
      </p>
      <p className="text-sm text-slate-500">With {captainName}. Hi {entry.fullName}.</p>
      <div className="flex flex-wrap gap-2">
        <Pill tone={entry.role === "goalie" ? "ice" : undefined}>{roleLabel(entry.role)}</Pill>
        <Pill>{assignmentLabel(team) ?? "Team not set"}</Pill>
        {entry.isTeamCaptain ? <Pill tone="good">Team captain</Pill> : null}
        <Pill>{season ? "Paid for season" : inNet && price <= 0 ? "Goalies skate free" : price <= 0 ? "No charge" : paymentMethodLabel(entry.paymentMethod)}</Pill>
      </div>
      <p className="text-sm font-semibold">
        Goalies {counts.goaliesIn}/{counts.goalieSpots} · Skaters {counts.skatersIn}/{counts.skaterSpots}
      </p>
      <details className="group rounded-3xl bg-white ring-1 ring-line [&_section]:ring-0">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-semibold text-glacier">
          See teams so far
          <span className="text-xs text-slate-500 group-open:hidden">Tap to open</span>
          <span className="hidden text-xs text-slate-500 group-open:inline">Tap to close</span>
        </summary>
        <div className="-mt-2">
          <TeamsBoard skateId={skate.id} teams={board.teams} players={board.players} editable={false} highlightId={entry.id} />
        </div>
      </details>
      <Notice text={notice} />
      {due.totalCents > 0 ? (
        <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
          <h2 className="font-semibold">What you owe</h2>
          <p className="mt-1 text-sm">
            {due.priorCents > 0 ? `Earlier skates ${formatUsd(due.priorCents)}. ` : ""}
            {due.thisCents > 0 ? `This skate ${formatUsd(due.thisCents)}. ` : ""}
            Total {formatUsd(due.totalCents)}.
          </p>
          <p className="mt-2 text-sm text-slate-600">Pay cash at the rink{due.instructions ? `, or ${due.instructions}` : ""}.</p>
          <form action={claimPaid} className="mt-3">
            <input type="hidden" name="token" value={token} />
            <SubmitButton variant="outline" pendingLabel="Telling your captain…">
              I paid
            </SubmitButton>
          </form>
          <p className="mt-2 text-xs text-slate-500">This tells your captain. They still mark you paid.</p>
        </section>
      ) : null}
      <p className="text-sm">
        {inNet ? (
          <>
            <strong>You&apos;re in net.</strong> {priceForRole(skate, entry.role) <= 0 ? "Goalies skate free." : null} You&apos;re currently {rosterStatusLabel(entry.status).toLowerCase()}.
          </>
        ) : (
          <>
            You&apos;re currently <strong>{rosterStatusLabel(entry.status).toLowerCase()}</strong>. No account needed.
          </>
        )}
      </p>
      {skate.status === "cancelled" ? (
        <p className="rounded-2xl bg-amber-50 px-3 py-3 text-sm">This skate was cancelled.</p>
      ) : (
        <div className="grid gap-3">
          <form action={confirmChoice} className="grid gap-3 rounded-3xl bg-white p-4 ring-1 ring-line">
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="status" value="in" />
            {price > 0 ? (
              <PaymentChoice defaultValue={entry.paymentMethod} instructions={paymentInstructions} />
            ) : (
              <p className="rounded-2xl bg-ice px-3 py-3 text-sm">{season ? "You're paid for the season. Tap in and you're on the ice." : inNet ? "Goalies skate free. Tap in and you're in net." : "No charge. Tap in and you're on the ice."}</p>
            )}
            <SubmitButton className="h-14 w-full" variant="good" pendingLabel="Saving…">
              I&apos;m in
            </SubmitButton>
          </form>
          <form action={confirmChoice}>
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="status" value="out" />
            <SubmitButton className="h-14 w-full" variant="outline" pendingLabel="Saving…">
              I&apos;m out
            </SubmitButton>
          </form>
        </div>
      )}
      {chat.status === "ok" ? (
        <SkateChat skateId={skate.id} token={token} canDelete={false} initialMessages={chat.messages} />
      ) : null}
      <a href="/contact.vcf" className="text-sm font-semibold text-glacier">
        Save Open Skate to contacts
      </a>
      <Link href="/skates" className="text-sm font-semibold text-glacier">
        Browse other open spots
      </Link>
    </main>
  );
}
