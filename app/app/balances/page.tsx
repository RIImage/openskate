import { redirect } from "next/navigation";
import { remindUnpaid, setChargeStatusAction } from "@/app/actions";
import { Notice } from "@/components/brand";
import { SubmitButton } from "@/components/bits";
import { Pill } from "@/components/ui/badge";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";
import { remindedAgo, remindedWithin24h } from "@/shared/charges";
import { formatUsd } from "@/shared/format";
import { formatPhone } from "@/shared/phone";
import { formatWhenShort } from "@/shared/time";

export default async function BalancesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const notice = one((await searchParams).notice);
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) redirect("/captains");
  const [players, total] = await Promise.all([repo.listPlayerBalances(profile.id), repo.outstandingCents(profile.id)]);
  const details = await Promise.all(players.map(async (player) => [player.contactId, await repo.listContactCharges(profile.id, player.contactId)] as const));
  const chargesByContact = new Map(details);

  return (
    <>
      <h1 className="font-display text-4xl uppercase leading-none">Balances</h1>
      <p className="text-sm text-slate-600">Money players still owe you, including earlier skates.</p>
      <Notice text={notice} />
      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Outstanding</p>
        <p className="font-display text-5xl uppercase leading-none">{formatUsd(total)}</p>
        <p className="mt-1 text-sm text-slate-600">{players.length} player{players.length === 1 ? "" : "s"} with an unpaid skate</p>
        {players.length > 0 ? (
          <form action={remindUnpaid} className="mt-3">
            <input type="hidden" name="all" value="1" />
            <SubmitButton variant="puck" pendingLabel="Sending…">
              Remind all unpaid
            </SubmitButton>
          </form>
        ) : (
          <p className="mt-3 text-sm text-slate-600">Nobody owes you right now.</p>
        )}
      </section>
      <ul className="grid gap-3">
        {players.map((player) => {
          const charges = (chargesByContact.get(player.contactId) ?? []).filter((charge) => charge.status === "unpaid");
          const recent = remindedWithin24h(player.lastRemindedAt);
          return (
            <li key={player.contactId} className="rounded-3xl bg-white p-4 ring-1 ring-line">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{player.fullName}</h2>
                  <p className="text-xs text-slate-500">{player.phone ? formatPhone(player.phone) : player.email ?? "No mobile"}</p>
                </div>
                <Pill tone="warn">{formatUsd(player.owedCents)}</Pill>
              </div>
              <p className="mt-2 text-sm text-slate-600">
                {player.unpaidCount} unpaid skate{player.unpaidCount === 1 ? "" : "s"}
                {player.oldestUnpaidAt ? ` · oldest ${formatWhenShort(player.oldestUnpaidAt)}` : ""}
              </p>
              <p className="text-xs text-slate-500">
                {remindedAgo(player.lastRemindedAt) ?? "Not reminded yet"}
                {player.reminderCount > 1 ? ` · ${player.reminderCount} reminders` : ""}
              </p>
              {recent ? <p className="mt-2 text-sm text-amber-800">Reminded in the last day. Send again only if you mean to.</p> : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <form action={remindUnpaid}>
                  <input type="hidden" name="contactId" value={player.contactId} />
                  <SubmitButton size="sm" variant={recent ? "outline" : "ice"} pendingLabel="Sending…" disabled={recent}>
                    Remind
                  </SubmitButton>
                </form>
                {recent ? (
                  <form action={remindUnpaid}>
                    <input type="hidden" name="contactId" value={player.contactId} />
                    <input type="hidden" name="force" value="1" />
                    <SubmitButton size="sm" variant="outline" pendingLabel="Sending…">
                      Send anyway
                    </SubmitButton>
                  </form>
                ) : null}
                <form action={setChargeStatusAction}>
                  <input type="hidden" name="contactId" value={player.contactId} />
                  <input type="hidden" name="settle" value="1" />
                  <input type="hidden" name="status" value="paid" />
                  <SubmitButton size="sm" variant="good" pendingLabel="Saving…">
                    Mark balance paid
                  </SubmitButton>
                </form>
                <form action={setChargeStatusAction}>
                  <input type="hidden" name="contactId" value={player.contactId} />
                  <input type="hidden" name="settle" value="1" />
                  <input type="hidden" name="status" value="waived" />
                  <SubmitButton size="sm" variant="ghost" pendingLabel="Saving…">
                    Waive balance
                  </SubmitButton>
                </form>
              </div>
              <ul className="mt-3 grid gap-2">
                {charges.map((charge) => (
                  <li key={charge.id} className="flex items-center justify-between gap-2 rounded-2xl bg-ice px-3 py-2 text-sm">
                    <div>
                      <p className="font-semibold">{charge.skateTitle}</p>
                      <p className="text-xs text-slate-600">
                        {formatWhenShort(charge.startsAt)}
                        {charge.rinkName ? ` · ${charge.rinkName}` : ""} · {formatUsd(charge.amountCents)}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <form action={setChargeStatusAction}>
                        <input type="hidden" name="chargeId" value={charge.id} />
                        <input type="hidden" name="status" value="paid" />
                        <SubmitButton size="sm" variant="outline" pendingLabel="…">
                          Paid
                        </SubmitButton>
                      </form>
                      <form action={setChargeStatusAction}>
                        <input type="hidden" name="chargeId" value={charge.id} />
                        <input type="hidden" name="status" value="waived" />
                        <SubmitButton size="sm" variant="ghost" pendingLabel="…">
                          Waive
                        </SubmitButton>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </>
  );
}
