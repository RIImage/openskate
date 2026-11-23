/** Normalize a US-leaning phone number to E.164, or return null if it is not usable. */
export function toE164(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("+")) {
    const digits = trimmed.slice(1).replace(/\D/g, "");
    if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
    return `+${digits}`;
  }
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/** Display a US E.164 number as (401) 555-1234. Other numbers stay as stored. */
export function formatPhone(value: string | null | undefined): string {
  if (!value) return "";
  const digits = value.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) {
    return `(${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  return value;
}

export function parsePlayerContact(input: {
  email?: string | null;
  phone?: string | null;
  requirePhone?: boolean;
}): { ok: true; email: string | null; phone: string | null } | { ok: false; error: string } {
  const email = input.email?.trim().toLowerCase() || null;
  if (email && !isEmail(email)) return { ok: false, error: "That email doesn't look right." };
  const rawPhone = input.phone?.trim() ?? "";
  if (!rawPhone) {
    if (input.requirePhone) return { ok: false, error: "Enter a mobile number, like (401) 555-1234." };
    return { ok: true, email, phone: null };
  }
  const phone = toE164(rawPhone);
  if (!phone) return { ok: false, error: "Enter a mobile number, like (401) 555-1234." };
  return { ok: true, email, phone };
}

export function isValidSlug(value: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length >= 2 && value.length <= 40;
}
