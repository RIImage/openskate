import { getRepo } from "@/lib/repo";

export async function GET() {
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) {
    return Response.json({ unread: 0, items: [] });
  }
  const requests = await repo.listJoinRequests(profile.id);
  const items = requests
    .filter((request) => request.status === "pending" && !request.seenAt)
    .map((request) => ({
      id: request.id,
      fullName: request.fullName,
      role: request.role,
      skateTitle: request.skateTitle,
      createdAt: request.createdAt,
    }));
  return Response.json({ unread: items.length, items });
}
