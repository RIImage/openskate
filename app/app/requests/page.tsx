import { redirect } from "next/navigation";
import { decideJoin } from "@/app/actions";
import { Notice } from "@/components/brand";
import { SubmitButton } from "@/components/bits";
import { Pill } from "@/components/ui/badge";
import { paymentMethodLabel } from "@/shared/payments";
import { assignmentLabel, joinStatusLabel, roleLabel } from "@/shared/roster";
import { Select } from "@/components/ui/input";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const notice = one((await searchParams).notice);
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || profile.role !== "captain") redirect("/captains");
  const requests = await repo.listJoinRequests(profile.id);
  const skateIds = [...new Set(requests.map((request) => request.skateId))];
  const teamsBySkate = new Map(
    await Promise.all(skateIds.map(async (skateId) => [skateId, await repo.listTeams(skateId)] as const)),
  );

  return (
    <>
      <h1 className="font-display text-4xl uppercase leading-none">Requests</h1>
      <Notice text={notice} />
      {requests.length === 0 ? (
        <p className="rounded-3xl bg-white p-4 text-sm text-slate-600 ring-1 ring-line">
          No skaters have asked for a spot yet. Open a skate to the marketplace and they can request with name and email.
        </p>
      ) : (
        <ul className="grid gap-3">
          {requests.map((request) => {
            const teams = teamsBySkate.get(request.skateId) ?? [];
            const chosen = teams.find((team) => team.id === request.teamId) ?? null;
            return (
            <li key={request.id} className="rounded-3xl bg-white p-4 ring-1 ring-line">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{request.fullName}</h2>
                  <p className="text-sm text-slate-600">{request.email}</p>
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
                  {teams.length > 0 ? (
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
