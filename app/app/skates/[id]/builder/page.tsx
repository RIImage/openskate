import { notFound, redirect } from "next/navigation";
import { TeamBuilder } from "@/components/team-builder";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";

export default async function TeamBuilderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const notice = one((await searchParams).notice);
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) redirect("/captains");
  const skate = await repo.getSkate(id);
  if (!skate || (profile.role !== "admin" && skate.captainId !== profile.id)) notFound();
  const [roster, teams] = await Promise.all([repo.listRoster(id), repo.listTeams(id)]);

  return (
    <TeamBuilder
      skateId={skate.id}
      title={skate.title}
      notice={notice ?? null}
      teams={teams.map((team) => ({ id: team.id, name: team.name, jerseyColor: team.jerseyColor }))}
      players={roster.map((row) => ({
        id: row.id,
        fullName: row.fullName,
        role: row.role,
        status: row.status,
        teamId: row.teamId,
        isTeamCaptain: row.isTeamCaptain,
        skill: null,
      }))}
    />
  );
}
