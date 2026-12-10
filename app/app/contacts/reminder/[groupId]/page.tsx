import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { appUrl, emailFrom } from "@/lib/env";
import { rinkLine } from "@/lib/messages";
import { getRepo } from "@/lib/repo";
import { weeklySms } from "@/shared/sms";
import { renderWeeklyReminder } from "@/shared/templates";
import { formatWhen } from "@/shared/time";

export default async function ReminderPreviewPage({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) redirect("/captains");
  const group = await repo.getGroup(groupId);
  if (!group || (profile.role !== "admin" && group.captainId !== profile.id)) notFound();
  const regulars = (await repo.listGroupRegulars(group.id)).filter(
    (contact) => contact.phone || (contact.email && !contact.emailOptOut),
  );
  const sample = regulars[0];
  const skates = await repo.listGroupSkatesUpcoming(group.id, 7);
  const cards = [];
  for (const skate of skates) {
    const roster = sample ? await repo.findRosterForContact(skate.id, sample.id) : null;
    cards.push({
      title: skate.title,
      whenLabel: formatWhen(skate.startsAt),
      rinkName: skate.rink.name,
      rinkAddress: rinkLine(skate.rink),
      confirmUrl: roster ? `${await appUrl()}/confirm/${roster.confirmToken}` : null,
    });
  }
  const rendered = sample
    ? renderWeeklyReminder({
        playerName: sample.fullName,
        groupName: group.name,
        skates: cards.length
          ? cards
          : [
              {
                title: "No skate in the next 7 days",
                whenLabel: "The Monday job skips a group when nothing is scheduled.",
                rinkName: "Open Skate",
                rinkAddress: "Warwick, RI",
                confirmUrl: null,
              },
            ],
        unsubscribeUrl: `${await appUrl()}/unsubscribe/${sample.unsubscribeToken}`,
      })
    : null;

  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-4xl uppercase leading-none">Weekly reminder</h1>
        <Link href="/app/contacts" className="text-sm font-semibold text-glacier">
          People
        </Link>
      </div>
      <p className="text-sm text-slate-600">This is a preview only. Weekly reminders are not texted or emailed.</p>
      {!rendered ? (
        <p className="text-sm text-slate-600">Mark at least one contact with a mobile number as a regular to preview this.</p>
      ) : (
        <>
        <pre className="whitespace-pre-wrap rounded-3xl bg-white p-4 text-sm ring-1 ring-line">
          {weeklySms({
            groupName: group.name,
            lines: cards.map((skate) =>
              skate.confirmUrl ? `${skate.whenLabel} ${skate.rinkName} ${skate.confirmUrl}` : `${skate.whenLabel} ${skate.rinkName}`,
            ),
          })}
        </pre>
        <div className="overflow-hidden rounded-3xl bg-white ring-1 ring-line">
          <div className="grid gap-1 border-b border-line px-4 py-3 text-sm">
            <p>
              <span className="text-slate-500">From </span>
              {emailFrom()}
            </p>
            <p>
              <span className="text-slate-500">To </span>
              {sample?.phone ?? sample?.email} and {Math.max(regulars.length - 1, 0)} other regulars
            </p>
            <p>
              <span className="text-slate-500">Subject </span>
              {rendered.subject}
            </p>
          </div>
          <iframe title="Weekly reminder preview" className="h-[640px] w-full bg-white" srcDoc={rendered.html} />
        </div>
        </>
      )}
    </>
  );
}
