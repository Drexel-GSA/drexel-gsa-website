import { splitEvents } from "@/lib/events";

type HomeEvent = { startsAt?: string | null; endsAt?: string | null; status?: string | null };

const easternParts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "numeric" });

/** Eastern academic year (Jul 1 – Jun 30) start year for a timestamp. */
function academicYear(ts: number) {
  const parts = easternParts.formatToParts(ts);
  const y = Number(parts.find((p) => p.type === "year")?.value);
  const m = Number(parts.find((p) => p.type === "month")?.value);
  return m >= 7 ? y : y - 1;
}

/** Build-time count of non-canceled events in the current academic year. */
export function eventsThisAcademicYear(items: HomeEvent[]) {
  const year = academicYear(Date.now());
  return items.filter((e) => e.status !== "canceled" && e.startsAt && academicYear(Date.parse(e.startsAt)) === year).length;
}

/** Most recent past events, preferring ones with photos. */
export function recentHighlights<T extends HomeEvent & { image?: unknown; gallery?: unknown[] | null }>(items: T[], limit = 3) {
  const seen = new Set<unknown>();
  // One highlight per event: a repeating event shows only its most recent date.
  const past = splitEvents(items).past.filter((e) => e.status !== "canceled").filter((e) => {
    const id = (e as { slug?: unknown }).slug;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const hasPhoto = (e: T) => Boolean(e.gallery?.length || e.image);
  return [...past.filter(hasPhoto), ...past.filter((e) => !hasPhoto(e))].slice(0, limit)
    .sort((a, b) => (b.startsAt ?? "").localeCompare(a.startsAt ?? ""));
}


const dayFmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", day: "numeric" });
const monthFmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short" });
const shortFmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" });

/** Eastern date-block parts for a card. */
export function dateBlock(value?: string | null) {
  if (!value) return null;
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return null;
  return { day: dayFmt.format(ts), month: monthFmt.format(ts), short: shortFmt.format(ts) };
}

const weekdayTimeFmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" });
const longFmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric" });

/** "Fri · 2:00 PM" — pairs with a date block so the date is never shown twice. */
export function weekdayTime(value?: string | null) {
  if (!value) return null;
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return null;
  const parts = weekdayTimeFmt.formatToParts(ts);
  const wd = parts.find((p) => p.type === "weekday")?.value;
  const time = parts.filter((p) => ["hour", "minute", "literal", "dayPeriod"].includes(p.type)).map((p) => p.value).join("").replace(/^[\s,]+/, "").trim();
  return `${wd} · ${time}`;
}

/** "Friday, January 22" */
export function longDate(value?: string | null) {
  if (!value) return null;
  const ts = Date.parse(value);
  return Number.isFinite(ts) ? longFmt.format(ts) : null;
}
