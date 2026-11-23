import "server-only";

import { getRepo, RepoError } from "@/lib/repo";
import { notify } from "@/lib/notify";
import { rinkLine, weeklyMessage } from "@/lib/messages";
import { weeklyReminderRecipients } from "@/shared/notify-rules";
import { formatWhen, weekKey } from "@/shared/time";
import { appUrl } from "@/lib/env";

export async function sendWeeklyReminders(options?: {
  groupId?: string;
  captainId?: string;
  force?: boolean;
}): Promise<{ emailed: number; skipped: number; groups: number; note?: string }> {
  const repo = await getRepo();
  const key = weekKey();
  let groups = options?.groupId
    ? [await repo.getGroup(options.groupId)].filter((group) => group !== null)
    : await repo.listReminderGroups();
  if (options?.captainId) {
    groups = groups.filter((group) => group.captainId === options.captainId);
  }
  if (options?.groupId && !groups.length) throw new RepoError("That group is not yours.");
  let emailed = 0;
  let skipped = 0;
  let considered = 0;
  for (const group of groups) {
    if (!group.weeklyReminderEnabled) continue;
    considered += 1;
    const skates = await repo.listGroupSkatesUpcoming(group.id, 7);
    if (!skates.length) continue;
    const contacts = weeklyReminderRecipients(await repo.listGroupRegulars(group.id), true);
    for (const contact of contacts) {
      const keys = [contact.phone, contact.email].filter((value): value is string => Boolean(value));
      if (!options?.force && keys.length) {
        const sent = await Promise.all(keys.map((recipient) => repo.hasWeeklyReminder(group.id, recipient, key)));
        if (sent.some(Boolean)) {
          skipped += 1;
          continue;
        }
      }
      const cards = [];
      for (const skate of skates) {
        const roster = await repo.findRosterForContact(skate.id, contact.id);
        cards.push({
          title: skate.title,
          whenLabel: formatWhen(skate.startsAt),
          rinkName: skate.rink.name,
          rinkAddress: rinkLine(skate.rink),
          confirmUrl: roster ? `${await appUrl()}/confirm/${roster.confirmToken}` : null,
        });
      }
      const log = await notify(
        await weeklyMessage({
          contact,
          groupName: group.name,
          groupId: group.id,
          skates: cards,
          weekKey: key,
        }),
      );
      if (log.status === "sent" || log.status === "mock_sent") emailed += 1;
      else skipped += 1;
    }
  }
  return {
    emailed,
    skipped,
    groups: considered,
    note: considered === 0 ? "Weekly reminders are off for that group." : undefined,
  };
}
