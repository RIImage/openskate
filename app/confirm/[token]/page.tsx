import Link from "next/link";
import { notFound } from "next/navigation";
import { confirmChoice } from "@/app/actions";
import { Wordmark } from "@/components/brand";
import { Notice } from "@/components/brand";
import { SubmitButton } from "@/components/bits";
import { Pill } from "@/components/ui/badge";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";
import { teamLabel } from "@/shared/roster";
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
  const { entry, skate, rink, captainName } = bundle;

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
      <div className="flex gap-2">
        <Pill>{teamLabel(entry.team) ?? "Team not set"}</Pill>
        <Pill>{entry.jerseyColor ? `${entry.jerseyColor} jersey` : "Jersey not set"}</Pill>
      </div>
      <Notice text={notice} />
      <p className="text-sm">
        You&apos;re currently <strong>{entry.status}</strong>. No account needed.
      </p>
      {skate.status === "cancelled" ? (
        <p className="rounded-2xl bg-amber-50 px-3 py-3 text-sm">This skate was cancelled.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <form action={confirmChoice}>
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="status" value="in" />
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
      <Link href="/" className="text-sm font-semibold text-glacier">
        Browse other open spots
      </Link>
    </main>
  );
}
