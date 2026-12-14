"use client";

import { Children, type ReactNode } from "react";
import { isPastAt, registrationLabel, registrationState, type RegistrationInput } from "@/lib/registration";
import { useNow } from "./use-now";

type Times = { startsAt?: string | null; endsAt?: string | null };

/**
 * Keeps only the children whose event has not ended yet (by the visitor's clock), up to `limit`.
 * `times[i]` belongs to the i-th child. Lets Home stay current between site rebuilds.
 */
export function LiveUpcoming({
  times,
  limit,
  builtAt,
  children,
  fallback = null,
  wrap,
}: {
  times: Times[];
  limit: number;
  builtAt: number;
  children: ReactNode;
  fallback?: ReactNode;
  wrap?: (kids: ReactNode[]) => ReactNode;
}) {
  const now = useNow(builtAt);
  const kids = Children.toArray(children).filter((_, i) => !isPastAt(times[i] ?? {}, now)).slice(0, limit);
  if (!kids.length) return <>{fallback}</>;
  return <>{wrap ? wrap(kids) : kids}</>;
}

/** Renders its children only while the event is still upcoming (by the visitor's clock). */
export function WhileUpcoming({ startsAt, endsAt, builtAt, children }: Times & { builtAt: number; children: ReactNode }) {
  const now = useNow(builtAt);
  return isPastAt({ startsAt, endsAt }, now) ? null : <>{children}</>;
}

const chipTone: Record<string, string> = {
  "sold-out": "bg-slate-800 text-white",
  opens: "border border-sky-600 bg-sky-50 text-sky-900",
  closed: "bg-slate-200 text-slate-700",
  open: "border border-emerald-600 bg-emerald-50 text-emerald-900",
};

/** Small registration status tag: "Sold out", "Registration opens Jan 5", "Registration closed", "Registration closes Jan 20". */
export function RegistrationChip({ event, builtAt, long = false, className = "" }: { event: RegistrationInput; builtAt: number; long?: boolean; className?: string }) {
  const now = useNow(builtAt);
  const state = registrationState(event, now);
  const label = registrationLabel(state, long);
  if (!label) return null;
  return <span className={`px-2 py-0.5 text-[0.7rem] font-bold tracking-[0.14em] uppercase ${chipTone[state.kind] ?? ""} ${className}`}>{label}</span>;
}

/**
 * The main registration button. Changes with the clock: "Register on DragonLink" while open,
 * "Registration opens …" before, "Registration closed" / "Sold out" after, "View on DragonLink" once the event is over.
 */
export function RegisterButton({
  event,
  href,
  builtAt,
  className,
  closedClassName,
  arrow,
  short = false,
}: {
  event: RegistrationInput;
  href: string;
  builtAt: number;
  className: string;
  closedClassName: string;
  arrow?: ReactNode;
  short?: boolean;
}) {
  const now = useNow(builtAt);
  const state = registrationState(event, now);
  const past = isPastAt(event, now);
  const off = event.status === "canceled" || (event.status === "postponed" && !event.previousStartsAt);
  const label =
    past || off ? (short ? "Details" : "View on DragonLink")
    : state.kind === "open" ? (short ? "Register" : "Register on DragonLink")
    : state.kind === "opens" ? (short ? "Opens soon" : registrationLabel(state, true))
    : state.kind === "sold-out" ? (short ? "Sold out" : "Sold out · View on DragonLink")
    : state.kind === "closed" ? (short ? "Closed" : "Registration closed · View on DragonLink")
    : "View on DragonLink";
  const active = !past && !off && state.kind === "open";
  return (
    <a href={href} className={active ? className : closedClassName}>
      {label}
      {arrow}
    </a>
  );
}
