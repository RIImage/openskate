import Link from "next/link";
import { redirect } from "next/navigation";
import { decideJoin } from "@/app/actions";
import { Notice } from "@/components/brand";
import { SubmitButton } from "@/components/bits";
import { MarkRequestsSeen } from "@/components/mark-requests-seen";
import { Pill } from "@/components/ui/badge";
import { formatPhone } from "@/shared/phone";
import { paymentMethodLabel } from "@/shared/payments";
import { assignmentLabel, joinStatusLabel, roleLabel, spotsRemaining } from "@/shared/roster";
import { Select } from "@/components/ui/input";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";
import type { PlayerRole } from "@/shared/types";

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const notice = one(query.notice);
  const filterRaw = one(query.role) ?? "all";
  const filter: "all" | PlayerRole = filterRaw === "goalie" || filterRaw === "skater" ? filterRaw : "all";
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) redirect("/captains");
  const latestAlert = profile.phone ? await repo.latestSmsTo(profile.phone) : null;
  const requests = (await repo.listJoinRequests(profile.id)).filter((request) => filter === "all" || request.role === filter);
  const skateIds = [...new Set(requests.map((request) => request.skateId))];
  const teamsBySkate = new Map(
    await Promise.all(skateIds.map(async (skateId) => [skateId, await repo.listTeams(skateId)] as const)),
  );
  const roomBySkate = new Map(
    await Promise.all(
      skateIds.map(async (skateId) => {
        const [skate, roster] = await Promise.all([repo.getSkate(skateId), repo.listRoster(skateId)]);
        return [
          skateId,
          {
            goalie: skate ? spotsRemaining(skate.goalieSpots, roster, "goalie") : 0,
            skater: skate ? spotsRemaining(skate.totalSpots, roster, "skater") : 0,
          },
        ] as const;
      }),
    ),
  );

  return (
    <>
      <h1 className="font-display text-4xl uppercase leading-none">Requests</h1>
      <MarkRequestsSeen />
      <div className="flex flex-wrap gap-2">
        {(["all", "goalie", "skater"] as const).map((option) => (
          <Link
            key={option}
            href={option === "all" ? "/app/requests" : `/app/requests?role=${option}`}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ${filter === option ? "bg-ink text-white" : "bg-white text-ink ring-1 ring-line"}`}
          >
            {option === "all" ? "All" : option === "goalie" ? "Goalie" : "Skater"}
          </Link>
        ))}
      </div>
      <Notice text={notice} />
      {latestAlert && (latestAlert.status === "failed" || latestAlert.status === "undelivered") ? (
        <p className="rounded-3xl bg-amber-50 px-4 py-3 text-sm text-amber-950 ring-1 ring-amber-200">
          Last text to your mobile failed{latestAlert.error ? `: ${latestAlert.error}` : ""}. The request is still here. Trial
          Twilio accounts only reach verified numbers.
        </p>
      ) : null}
      {requests.length === 0 ? (
        <p className="rounded-3xl bg-white p-4 text-sm text-slate-600 ring-1 ring-line">
          No one has asked for a spot yet. Open a skate to the marketplace and they can request with a name and mobile number.
        </p>
      ) : (
        <ul className="grid gap-3">
          {requests.map((request) => {
            const teams = teamsBySkate.get(request.skateId) ?? [];
            const chosen = teams.find((team) => team.id === request.teamId) ?? null;
            const room = roomBySkate.get(request.skateId) ?? { goalie: 0, skater: 0 };
            const goalieFull = request.role === "goalie" && room.goalie <= 0;
            const skaterFull = request.role === "skater" && room.skater <= 0;
            const canAddAsSkater = goalieFull && room.skater > 0;
            return (
            <li key={request.id} className="rounded-3xl bg-white p-4 ring-1 ring-line">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{request.fullName}</h2>
                  <p className="text-sm text-slate-600">
                    {request.phone ? formatPhone(request.phone) : "No mobile"}
                    {request.email ? ` · ${request.email}` : ""}
                  </p>
                  <p className="text-sm text-slate-500">{request.skateTitle}</p>
                  <p className="text-sm font-semibold">
                    {roleLabel(request.role)} · {request.role === "goalie" && !request.paymentMethod ? "No charge" : paymentMethodLabel(request.paymentMethod)}
                  </p>
                  <p className="text-sm">{assignmentLabel(chosen) ?? "No team picked"}</p>
                </div>
                <Pill tone={request.status === "approved" ? "good" : request.status === "declined" ? "out" : "warn"}>
                  {joinStatusLabel(request.status)}
                </Pill>
              </div>
              {request.status === "pending" ? (
                <div className="mt-3 grid gap-2">
                  {goalieFull ? <p className="text-sm text-amber-950">Goalie spots are full.</p> : null}
                  {skaterFull ? <p className="text-sm text-amber-950">Skater spots are full.</p> : null}
                  {skaterFull ? null : canAddAsSkater ? (
                    <form action={decideJoin} className="grid gap-2">
                      <input type="hidden" name="id" value={request.id} />
                      <input type="hidden" name="status" value="approved" />
                      <input type="hidden" name="asRole" value="skater" />
                      {teams.length > 0 ? (
                        <Select name="teamId" defaultValue={request.teamId ?? teams[0]?.id} aria-label={`Team for ${request.fullName}`}>
                          {teams.map((team) => (
                            <option key={team.id} value={team.id}>
                              {assignmentLabel(team)}
                            </option>
                          ))}
                        </Select>
                      ) : null}
                      <SubmitButton className="w-full" variant="good" pendingLabel="…">
                        Add as skater?
                      </SubmitButton>
                    </form>
                  ) : goalieFull ? null : teams.length > 0 ? (
                    <form action={decideJoin} className="grid gap-2">
                      <input type="hidden" name="id" value={request.id} />
                      <input type="hidden" name="status" value="approved" />
                      <Select name="teamId" defaultValue={request.teamId ?? teams[0]?.id} aria-label={`Team for ${request.fullName}`}>
                        {teams.map((team) => (
                          <option key={team.id} value={team.id}>
                            {assignmentLabel(team)}
                          </option>
                        ))}
                      </Select>
                      <SubmitButton className="w-full" variant="good" pendingLabel="…">
                        Approve
                      </SubmitButton>
                    </form>
                  ) : (
                    <form action={decideJoin}>
                      <input type="hidden" name="id" value={request.id} />
                      <input type="hidden" name="status" value="approved" />
                      <SubmitButton className="w-full" variant="good" pendingLabel="…">
                        Approve
                      </SubmitButton>
                    </form>
                  )}
                  <form action={decideJoin}>
                    <input type="hidden" name="id" value={request.id} />
                    <input type="hidden" name="status" value="declined" />
                    <SubmitButton className="w-full" variant="outline" pendingLabel="…">
                      Decline
                    </SubmitButton>
                  </form>
                </div>
              ) : null}
            </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
