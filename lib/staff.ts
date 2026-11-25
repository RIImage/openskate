export function isSkateStaff(role: string | null | undefined): boolean {
  return role === "admin" || role === "captain";
}

export function canManageSkate(
  profile: { id: string; role: string } | null | undefined,
  skate: { captainId: string } | null | undefined,
): boolean {
  if (!profile || !skate || !isSkateStaff(profile.role)) return false;
  return profile.role === "admin" || skate.captainId === profile.id;
}
