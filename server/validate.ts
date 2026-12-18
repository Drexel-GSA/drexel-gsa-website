import { HttpError } from "./http.ts";

type StrOpts = { max: number; required?: boolean; min?: number };

/** Trimmed string, or null when optional and empty. Rejects control characters other than newlines and tabs. */
export function str(body: Record<string, unknown>, field: string, opts: StrOpts): string | null {
  const v = body[field];
  if (v === undefined || v === null || (typeof v === "string" && v.trim() === "")) {
    if (opts.required) throw new HttpError(400, `${label(field)} is required.`);
    return null;
  }
  if (typeof v !== "string") throw new HttpError(400, `${label(field)} must be text.`);
  const s = v.trim();
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(s)) throw new HttpError(400, `${label(field)} contains invalid characters.`);
  if (s.length > opts.max) throw new HttpError(400, `${label(field)} must be ${opts.max} characters or fewer.`);
  if (opts.min && s.length < opts.min) throw new HttpError(400, `${label(field)} must be at least ${opts.min} characters.`);
  return s;
}

const EMAIL = /^[^\s@<>()",;:]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

export function email(body: Record<string, unknown>, field: string, required = false): string | null {
  const s = str(body, field, { max: 254, required });
  if (s === null) return null;
  if (!EMAIL.test(s)) throw new HttpError(400, `${label(field)} must be an email address.`);
  return s.toLowerCase();
}

/** A calendar date "YYYY-MM-DD" that really exists. */
export function date(body: Record<string, unknown>, field: string, required = false): string | null {
  const s = str(body, field, { max: 10, required });
  if (s === null) return null;
  if (!isDate(s)) throw new HttpError(400, `${label(field)} must be a date like 2027-01-31.`);
  return s;
}

export function isDate(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** A month "YYYY-MM". */
export function period(value: unknown, field = "period"): string {
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    throw new HttpError(400, `${label(field)} must be a month like 2027-01.`);
  }
  return value;
}

export function int(body: Record<string, unknown>, field: string, opts: { min: number; max: number; required?: boolean }): number | null {
  const v = body[field];
  if (v === undefined || v === null || v === "") {
    if (opts.required) throw new HttpError(400, `${label(field)} is required.`);
    return null;
  }
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < opts.min || n > opts.max) {
    throw new HttpError(400, `${label(field)} must be a whole number from ${opts.min} to ${opts.max}.`);
  }
  return n;
}

/** Dollars (number or "12.50") to whole cents. */
export function cents(body: Record<string, unknown>, field: string, maxDollars = 100_000): number | null {
  const v = body[field];
  if (v === undefined || v === null || v === "") return null;
  const n = typeof v === "string" ? Number(v.replace(/[$,\s]/g, "")) : v;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > maxDollars) {
    throw new HttpError(400, `${label(field)} must be an amount from $0 to $${maxDollars.toLocaleString("en-US")}.`);
  }
  return Math.round(n * 100);
}

export function oneOf<T extends string>(body: Record<string, unknown>, field: string, options: readonly T[], required = false): T | null {
  const v = body[field];
  if (v === undefined || v === null || v === "") {
    if (required) throw new HttpError(400, `${label(field)} is required.`);
    return null;
  }
  if (typeof v !== "string" || !options.includes(v as T)) {
    throw new HttpError(400, `${label(field)} must be one of: ${options.join(", ")}.`);
  }
  return v as T;
}

export function bool(body: Record<string, unknown>, field: string): boolean | null {
  const v = body[field];
  if (v === undefined || v === null) return null;
  if (typeof v !== "boolean") throw new HttpError(400, `${label(field)} must be true or false.`);
  return v;
}

function label(field: string) {
  const s = field.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

