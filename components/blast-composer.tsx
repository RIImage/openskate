"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Label, TextArea } from "@/components/ui/input";
import { BLAST_MAX, blastText, smsSegments } from "@/shared/sms";

export function BlastComposer({
  action,
  skateId,
  whosIn,
  recipients,
}: {
  action: (formData: FormData) => void | Promise<void>;
  skateId: string;
  whosIn: string;
  recipients: number;
}) {
  const [body, setBody] = useState("");
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState(false);
  const preview = blastText(body) ?? "";
  const texts = smsSegments(preview);
  const over = preview.length >= BLAST_MAX;

  return (
    <form action={action} className="grid gap-2 rounded-3xl bg-white p-4 ring-1 ring-line">
      <input type="hidden" name="skateId" value={skateId} />
      <input type="hidden" name="confirm" value="yes" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor="blast">Text the roster</Label>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setBody((current) => (current.trim() ? `${current.trim()}\n\n${whosIn}` : whosIn));
              setAsking(false);
            }}
          >
            Put who&apos;s in here
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={async () => {
              await navigator.clipboard.writeText(whosIn);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? "Copied" : "Copy who's in"}
          </Button>
        </div>
      </div>
      <TextArea
        id="blast"
        name="body"
        required
        rows={8}
        maxLength={BLAST_MAX}
        value={body}
        onChange={(event) => {
          setBody(event.target.value);
          setAsking(false);
        }}
        placeholder="Type a message, or tap Put who's in here to send the teams."
      />
      <p className={`text-xs ${over ? "text-amber-800" : "text-slate-500"}`}>
        {preview.length}/{BLAST_MAX} characters · about {texts} text{texts === 1 ? "" : "s"} per player · {texts * recipients} total
        {over ? " · long messages are cut at the limit" : ""}
      </p>
      {asking ? (
        <div className="grid gap-2 rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-200" role="alertdialog" aria-label="Confirm blast">
          <p className="text-sm">
            Text this to the {recipients} player{recipients === 1 ? "" : "s"} who {recipients === 1 ? "is" : "are"} In or Pending? Players marked Out and opted-out numbers are skipped. Players with no mobile get email.
          </p>
          <div className="flex flex-wrap gap-2">
            <SubmitButton size="sm" variant="puck" pendingLabel="Sending…">
              Yes, send it
            </SubmitButton>
            <Button type="button" size="sm" variant="ghost" onClick={() => setAsking(false)}>
              Never mind
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" variant="outline" className="w-full" disabled={!preview} onClick={() => setAsking(true)}>
          Send blast
        </Button>
      )}
    </form>
  );
}
