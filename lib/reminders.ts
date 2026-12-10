import "server-only";

/**
 * Weekly reminders do not text or email. The cron route and the People screen both call this,
 * and both get the same no-op so a schedule or a button cannot send.
 */
export async function sendWeeklyReminders(options?: {
  groupId?: string;
  captainId?: string;
  force?: boolean;
}): Promise<{ emailed: number; skipped: number; groups: number; note?: string }> {
  void options;
  return {
    emailed: 0,
    skipped: 0,
    groups: 0,
    note: "Weekly reminders are off. Nothing was texted or emailed.",
  };
}
