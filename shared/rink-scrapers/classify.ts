import type { RinkSessionKind } from "../types";

function normalize(title: string): string {
  return title
    .toLowerCase()
    .replace(/&amp;/g, "&")
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9&+]+/g, " ")
    .trim();
}

/** Titles that are not public ice even when they contain a matching word. */
const NOT_PUBLIC = [
  /\bcancel+ed\b/,
  /\bclosed\b/,
  /\bno (public|open|stick)\b/,
  /\bprivate\b/,
  /\brental\b/,
  /\blessons?\b/,
  /\blearn to\b/,
  /\bcurl(ing)?\b/,
  /\bclinic\b/,
  /\bcamp\b/,
  /\btryouts?\b/,
  /\bfreestyle\b/,
  /\bfigure\b/,
  /\bpractice\b/,
  /\bgame\b/,
  /\bvs\b/,
  /\bbirthday\b/,
];

/**
 * Map a rink's own session label to one of our kinds. Returns null when the
 * session is not public ice (lessons, rentals, games, cancellations).
 * With `publicOnly` (a feed that lists nothing but public sessions), a label
 * we can't place becomes "other" instead of being dropped.
 */
/** True when a label is clearly not public ice (lessons, curling, rentals…). Unknown labels are not "not public". */
export function isNotPublicLabel(title: string): boolean {
  const text = normalize(title);
  return NOT_PUBLIC.some((pattern) => pattern.test(text));
}

export function classifySession(title: string, options: { publicOnly?: boolean } = {}): RinkSessionKind | null {
  const text = normalize(title);
  if (!text) return null;
  if (NOT_PUBLIC.some((pattern) => pattern.test(text))) return null;
  const kind = matchKind(text);
  if (kind) return kind;
  return options.publicOnly ? "other" : null;
}

function matchKind(text: string): RinkSessionKind | null {
  if (/\bstick (&|and|n|\+)? ?(puck|shoot)\b|\bstick ?& ?puck\b|\bsticks? and pucks?\b|\bstick time\b/.test(text)) return "stick_puck";
  if (/\b(open|drop ?in|pick ?up|adult|senior|noon|lunch(time)?|morning|rat) hockey\b|\bhockey drop ?in\b|\bopen (ice )?hockey\b|\bshinny\b|\bpick ?up\b|\bdrop ?in\b|\bpond hockey\b|\bpublic hockey\b/.test(text)) {
    return "open_hockey";
  }
  if (/\bpublic (skat(e|ing)|session)\b|\bopen skat(e|ing)\b|\bfamily skat(e|ing)\b|\bgeneral skat(e|ing)\b|\bpublic\b|\bskate night\b|\bcosmic skate\b|\bglow skate\b|\badult skate\b|\bparent (and|&) (tot|child)\b|\btot skate\b|\brec(reation(al)?)? (ice )?skat(e|ing)\b|\buniversity skate\b/.test(text)) {
    return "public_skate";
  }
  return null;
}

export const SESSION_KIND_LABEL: Record<RinkSessionKind, string> = {
  open_hockey: "Open hockey",
  stick_puck: "Stick & puck",
  public_skate: "Public skate",
  other: "Rink session",
};
