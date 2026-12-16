import { Input, Label, Select, TextArea } from "@/components/ui/input";
import type { Rink } from "@/shared/types";

/** Fields shared by the public "post open ice" form and the admin form. */
export function IceSlotFields({ rinks, defaultRinkId }: { rinks: Rink[]; defaultRinkId?: string | null }) {
  const ri = rinks.filter((rink) => rink.region === "RI");
  const others = rinks.filter((rink) => rink.region !== "RI");
  return (
    <>
      <div className="grid gap-1">
        <Label htmlFor="rinkId">Rink</Label>
        <Select id="rinkId" name="rinkId" defaultValue={defaultRinkId ?? ri[0]?.id} required>
          <optgroup label="Rhode Island">
            {ri.map((rink) => (
              <option key={rink.id} value={rink.id}>
                {rink.name} — {rink.city}
              </option>
            ))}
          </optgroup>
          <optgroup label="Connecticut and Massachusetts">
            {others.map((rink) => (
              <option key={rink.id} value={rink.id}>
                {rink.name} — {rink.city}, {rink.region}
              </option>
            ))}
          </optgroup>
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-1">
          <Label htmlFor="startsAt">Start (Eastern)</Label>
          <Input id="startsAt" name="startsAt" type="datetime-local" required />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="minutes">Length (minutes)</Label>
          <Input id="minutes" name="minutes" type="number" min={15} max={360} step={5} defaultValue={60} required />
        </div>
      </div>
      <div className="grid gap-1">
        <Label htmlFor="price">Price</Label>
        <Input id="price" name="price" placeholder="$350/hr" maxLength={40} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-1">
          <Label htmlFor="contactName">Contact name</Label>
          <Input id="contactName" name="contactName" placeholder="Front desk" maxLength={60} />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="contact">Phone, email or booking link</Label>
          <Input id="contact" name="contact" placeholder="(401) 555-0100" maxLength={300} required />
        </div>
      </div>
      <div className="grid gap-1">
        <Label htmlFor="notes">Notes</Label>
        <TextArea id="notes" name="notes" placeholder="Full sheet, two locker rooms, half-ice OK…" maxLength={300} />
      </div>
    </>
  );
}
