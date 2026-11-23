import { changeOwnPassword } from "@/app/actions";
import { StateForm, SubmitButton } from "@/components/bits";
import { Input, Label } from "@/components/ui/input";

export function ChangePasswordForm({ className }: { className?: string }) {
  return (
    <StateForm action={changeOwnPassword} className={className ?? "grid gap-3"}>
      <div className="grid gap-1">
        <Label htmlFor="current-password">Current password</Label>
        <Input id="current-password" name="current-password" type="password" autoComplete="current-password" required />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="new-password">New password</Label>
        <Input id="new-password" name="new-password" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="confirm-password">Confirm new password</Label>
        <Input id="confirm-password" name="confirm-password" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      <SubmitButton pendingLabel="Updating…">Update password</SubmitButton>
    </StateForm>
  );
}
