import { redirect } from "next/navigation";
import { createContactAction, createGroupAction, setContactGoalie, setContactRegular, setContactSeasonPass, updateContactAction } from "@/app/actions";
import { Notice } from "@/components/brand";
import { SubmitButton } from "@/components/bits";
import { Input, Label, Select } from "@/components/ui/input";
import { formatPhone } from "@/shared/phone";
import { SMS_CAPTAIN_ADD_CONSENT } from "@/shared/sms";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const notice = one((await searchParams).notice);
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) redirect("/captains");
  const [groups, contacts] = await Promise.all([repo.listGroups(profile.id), repo.listContacts(profile.id)]);

  return (
    <>
      <h1 className="font-display text-4xl uppercase leading-none">People</h1>
      <Notice text={notice} />
      <section className="grid gap-3">
        <h2 className="font-semibold">Groups</h2>
        {groups.length === 0 ? <p className="text-sm text-slate-600">No groups yet. Tuesday regulars is a good first one.</p> : null}
        {groups.map((group) => {
          const regulars = contacts.filter((contact) => contact.groupId === group.id && contact.isRegular).length;
          const seasonPasses = contacts.filter((contact) => contact.groupId === group.id && contact.seasonPass).length;
          return (
            <article key={group.id} className="rounded-3xl bg-white p-4 ring-1 ring-line">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold">{group.name}</h3>
                  <p className="text-sm text-slate-600">
                    {regulars} regulars{seasonPasses ? ` · ${seasonPasses} season pass` : ""}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-sm text-slate-600">Weekly reminder texts are off. Nothing sends on a schedule.</p>
            </article>
          );
        })}
        <form action={createGroupAction} className="grid gap-2 rounded-3xl bg-white p-4 ring-1 ring-line">
          <Input name="name" placeholder="Group name" required />
          <SubmitButton variant="outline" pendingLabel="Adding…">
            Add group
          </SubmitButton>
        </form>
      </section>
      <section className="grid gap-3">
        <h2 className="font-semibold">Contacts</h2>
        <p className="text-sm text-slate-600">
          Season pass players are added to every new skate in their group, already marked paid. Tap &quot;Paid for season&quot; on a roster card or use the button here.
        </p>
        <ul className="grid gap-2">
          {contacts.map((contact) => (
            <li key={contact.id} className="grid gap-3 rounded-2xl bg-white px-3 py-3 ring-1 ring-line">
              <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold">{contact.fullName}</p>
                <p className="text-xs text-slate-500">
                  {contact.phone ? formatPhone(contact.phone) : "No mobile"}
                  {contact.email ? ` · ${contact.email}` : ""}
                  {contact.emailOptOut ? " · email unsubscribed" : ""}
                  {` · ${contact.isGoalie ? "Goalie" : "Skater"}`}
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <form action={setContactGoalie}>
                  <input type="hidden" name="contactId" value={contact.id} />
                  <input type="hidden" name="isGoalie" value={contact.isGoalie ? "false" : "true"} />
                  <SubmitButton size="sm" variant={contact.isGoalie ? "ice" : "outline"} pendingLabel="…">
                    {contact.isGoalie ? "Goalie" : "Make goalie"}
                  </SubmitButton>
                </form>
                <form action={setContactRegular}>
                  <input type="hidden" name="contactId" value={contact.id} />
                  <input type="hidden" name="isRegular" value={contact.isRegular ? "false" : "true"} />
                  <SubmitButton size="sm" variant={contact.isRegular ? "good" : "outline"} pendingLabel="…">
                    {contact.isRegular ? "Regular" : "Make regular"}
                  </SubmitButton>
                </form>
                <form action={setContactSeasonPass}>
                  <input type="hidden" name="contactId" value={contact.id} />
                  <input type="hidden" name="seasonPass" value={contact.seasonPass ? "false" : "true"} />
                  <SubmitButton size="sm" variant={contact.seasonPass ? "good" : "outline"} pendingLabel="…">
                    {contact.seasonPass ? "Season pass" : "Give season pass"}
                  </SubmitButton>
                </form>
              </div>
              </div>
              <details>
                <summary className="cursor-pointer text-xs font-semibold text-glacier">Edit</summary>
                <form action={updateContactAction} className="mt-3 grid gap-2">
                  <input type="hidden" name="contactId" value={contact.id} />
                  <Label htmlFor={`name-${contact.id}`}>Name</Label>
                  <Input id={`name-${contact.id}`} name="fullName" defaultValue={contact.fullName} required />
                  <Label htmlFor={`phone-${contact.id}`}>Mobile</Label>
                  <Input id={`phone-${contact.id}`} name="phone" type="tel" autoComplete="tel" defaultValue={formatPhone(contact.phone)} placeholder="(401) 555-1234" required />
                  <p className="text-xs leading-relaxed text-slate-500">{SMS_CAPTAIN_ADD_CONSENT}</p>
                  <Label htmlFor={`email-${contact.id}`}>Email (optional)</Label>
                  <Input id={`email-${contact.id}`} name="email" type="email" autoComplete="email" defaultValue={contact.email ?? ""} />
                  <Label htmlFor={`position-${contact.id}`}>Position</Label>
                  <Select id={`position-${contact.id}`} name="position" defaultValue={contact.isGoalie ? "goalie" : "skater"}>
                    <option value="skater">Skater</option>
                    <option value="goalie">Goalie</option>
                  </Select>
                  <SubmitButton size="sm" variant="outline" pendingLabel="Saving…">
                    Save
                  </SubmitButton>
                </form>
              </details>
            </li>
          ))}
        </ul>
        <form action={createContactAction} className="grid gap-2 rounded-3xl bg-white p-4 ring-1 ring-line">
          <Input name="fullName" placeholder="Name" required />
          <Input name="phone" type="tel" autoComplete="tel" placeholder="Mobile (401) 555-1234" required />
          <p className="text-xs leading-relaxed text-slate-500">{SMS_CAPTAIN_ADD_CONSENT}</p>
          <Input name="email" type="email" placeholder="Email (optional)" />
          <Select name="position" defaultValue="skater" aria-label="Position">
            <option value="skater">Skater</option>
            <option value="goalie">Goalie</option>
          </Select>
          <Select name="groupId" defaultValue="" aria-label="Group">
            <option value="">No group</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </Select>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="isRegular" className="h-4 w-4" />
            Regular
          </label>
          <SubmitButton pendingLabel="Saving…">Add contact</SubmitButton>
        </form>
      </section>
    </>
  );
}
