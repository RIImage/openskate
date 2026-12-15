"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/bits";
import { Button } from "@/components/ui/button";

type ButtonProps = React.ComponentProps<typeof Button>;

/**
 * A button that asks before it acts. The first tap only opens the question;
 * the action runs on the second, explicit tap. Sends confirm=yes so the server
 * can refuse posts that skipped the question.
 */
export function ConfirmAction({
  action,
  fields,
  label,
  question,
  confirmLabel,
  pendingLabel = "Working…",
  variant = "outline",
  size,
  confirmVariant = "puck",
  className,
}: {
  action: (formData: FormData) => void | Promise<void>;
  fields: Record<string, string>;
  label: React.ReactNode;
  question: React.ReactNode;
  confirmLabel: string;
  pendingLabel?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  confirmVariant?: ButtonProps["variant"];
  className?: string;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button type="button" variant={variant} size={size} className={className} onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  }
  return (
    <form action={action} className="grid w-full gap-2 rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-200" role="alertdialog" aria-label="Confirm">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <input type="hidden" name="confirm" value="yes" />
      <div className="text-sm">{question}</div>
      <div className="flex flex-wrap gap-2">
        <SubmitButton size="sm" variant={confirmVariant} pendingLabel={pendingLabel}>
          {confirmLabel}
        </SubmitButton>
        <Button type="button" size="sm" variant="ghost" onClick={() => setAsking(false)}>
          Never mind
        </Button>
      </div>
    </form>
  );
}
