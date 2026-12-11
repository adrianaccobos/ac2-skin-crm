type Field = string | null | undefined;

export function normalizeEmail(value: Field): string | null {
  const email = value?.trim().toLowerCase();
  if (!email || email.length > 254) return null;

  const parts = email.split("@");
  if (parts.length !== 2) return null;
  const [local, domain] = parts;
  const atoms = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
  const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  const labels = domain.split(".");
  if (local.length > 64 || !atoms.test(local) || labels.length < 2 || !labels.every(item => label.test(item))) {
    return null;
  }

  // Keep dots and plus tags. Provider-specific rewriting can merge different addresses.
  return email;
}

export function normalizePhone(value: Field): string | null {
  const input = value?.trim() ?? "";
  if (!/^[+0-9 ().-]+$/.test(input)) return null;

  const compact = input.replace(/[ ().-]/g, "");
  const phone = compact.startsWith("00") ? "+" + compact.slice(2) : compact;
  if (/^\+34[67]\d{8}$/.test(phone) || /^\+447\d{9}$/.test(phone)) return phone;
  if (/^[67]\d{8}$/.test(phone)) return "+34" + phone;
  if (/^07\d{9}$/.test(phone)) return "+44" + phone.slice(1);
  return null;
}

function normalizeText(value: Field): string | null {
  const text = value?.trim().normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/[’‘]/g, "'").replace(/\s+/gu, " ").toLowerCase();
  return text && /\p{L}/u.test(text) && /^[\p{L} .'-]+$/u.test(text) ? text : null;
}

export function normalizeName(value: Field): string | null {
  return normalizeText(value);
}

export function normalizeCity(value: Field): string | null {
  return normalizeText(value);
}

export type NormalizedDate = { iso: string; precision: "day" | "second" };

export function normalizeDate(value: Field): NormalizedDate | null {
  const input = value?.trim() ?? "";
  const dayFirst = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(input);
  const iso = dayFirst ? `${dayFirst[3]}-${dayFirst[2]}-${dayFirst[1]}` : input;
  const parts = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}:\d{2})Z)?$/.exec(iso);
  if (!parts) return null;
  const [, calendarDay, time] = parts;
  const candidate = `${calendarDay}T${time ?? "00:00:00"}.000Z`;
  const parsed = new Date(candidate);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString() !== candidate) return null;

  // Midnight UTC is a storage convention for unknown times, not an observed timestamp.
  return { iso: candidate, precision: time ? "second" : "day" };
}

export function normalizeAmount(value: Field): number | null {
  const amount = /^(\d+)(?:[.,](\d{2}))?(?:\s*€)?$/.exec(value?.trim() ?? "");
  if (!amount) return null;
  const cents = Number(amount[1]) * 100 + Number(amount[2] ?? "0");
  return Number.isSafeInteger(cents) ? cents : null;
}

export function normalizeOptIn(value: Field): boolean | null {
  switch (value?.trim().toLowerCase()) {
    case "yes": return true;
    case "no": return false;
    default: return null;
  }
}

export function normalizeIdentity(row: { full_name: Field; city: Field; email?: Field; phone: Field }) {
  // Recover a misplaced phone only when its own field is blank and the value is parseable.
  const recoveredPhone = row.phone?.trim() ? null : normalizePhone(row.full_name);
  return {
    name: normalizeName(row.full_name),
    city: normalizeCity(row.city),
    email: normalizeEmail(row.email),
    phone: normalizePhone(row.phone) ?? recoveredPhone,
    phoneRecoveredFromName: recoveredPhone !== null,
  };
}
