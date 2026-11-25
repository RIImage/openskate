import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { emailFrom } from "@/lib/env";
import { inviteMessage, rosterTarget } from "@/lib/messages";
import { getRepo } from "@/lib/repo";

export default async function InvitePreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) redirect("/captains");
  const skate = await repo.getSkate(id);
  if (!skate || (profile.role !== "admin" && skate.captainId !== profile.id)) notFound();
  const rink = await repo.getRink(skate.rinkId);
  if (!rink) notFound();
  const roster = await repo.listRoster(id);
  const teams = await repo.listTeams(id);
  const player = roster.find((row) => row.teamId && (row.phone || row.email)) ?? roster.find((row) => row.phone || row.email) ?? roster[0];
  if (!player) {
    return (
      <>
        <h1 className="font-display text-4xl uppercase">Invite preview</h1>
        <p className="text-sm text-slate-600">Add a player before previewing the invite.</p>
        <Link href={`/app/skates/${id}`} className="text-sm font-semibold text-glacier">
          Back to roster
        </Link>
      </>
    );
  }
  const target = await rosterTarget(repo, player);
  const message = await inviteMessage({
    ...target,
    name: player.fullName,
    roster: player,
    skate,
    rink,
    teams,
    profileInstructions: profile.paymentInstructions,
  });

  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-4xl uppercase leading-none">Invite</h1>
        <Link href={`/app/skates/${id}`} className="text-sm font-semibold text-glacier">
          Roster
        </Link>
      </div>
      <p className="text-sm text-slate-600">
        {player.fullName} gets the text when they have a mobile number. Email is only the fallback.
      </p>
      {message.smsBody ? (
        <pre className="whitespace-pre-wrap rounded-3xl bg-white p-4 text-sm ring-1 ring-line">{message.smsBody}</pre>
      ) : null}
      <div className="overflow-hidden rounded-3xl bg-white ring-1 ring-line">
        <div className="grid gap-1 border-b border-line px-4 py-3 text-sm">
          <p>
            <span className="text-slate-500">From </span>
            {emailFrom()}
          </p>
          <p>
            <span className="text-slate-500">To </span>
            {player.phone ?? player.email ?? "no contact on file"}
          </p>
          <p>
            <span className="text-slate-500">Subject </span>
            {message.subject}
          </p>
        </div>
        <iframe title="Skate invite email preview" className="h-[680px] w-full bg-white" srcDoc={message.html} />
      </div>
    </>
  );
}
