"use client";

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

export const inputCls =
  "mt-1 block w-full border border-slate-300 bg-white px-3 py-2 text-[0.95rem] text-slate-900 focus:border-drexel-blue focus:outline-2 focus:outline-offset-0 focus:outline-drexel-blue";

export function Button({ variant = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "danger" }) {
  const look =
    variant === "primary"
      ? "bg-drexel-navy text-white hover:bg-drexel-blue"
      : variant === "danger"
        ? "border border-red-700 text-red-800 hover:bg-red-50"
        : "border border-slate-300 text-drexel-navy hover:border-drexel-navy";
  return <button type="button" {...props} className={`inline-flex min-h-10 items-center justify-center px-4 text-sm font-semibold disabled:opacity-50 ${look} ${className}`} />;
}

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="font-semibold text-drexel-navy">{label}</span>
      {children}
    </label>
  );
}

export function Panel({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
        <h2 className="font-display text-xl font-bold tracking-wide text-drexel-navy uppercase">{title}</h2>
        {actions}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

const chipColors: Record<string, string> = {
  new: "bg-amber-100 text-amber-900",
  triage: "bg-sky-100 text-sky-900",
  approved: "bg-emerald-100 text-emerald-900",
  declined: "bg-slate-200 text-slate-800",
  done: "bg-slate-100 text-slate-700",
  overdue: "bg-red-100 text-red-900",
  admin: "bg-drexel-navy text-white",
  officer: "bg-slate-100 text-slate-800",
  inactive: "bg-slate-200 text-slate-600",
};

export function Chip({ value, label }: { value: string; label?: string }) {
  return <span className={`inline-block px-2 py-0.5 text-xs font-bold tracking-wide uppercase ${chipColors[value] ?? "bg-slate-100 text-slate-800"}`}>{label ?? value}</span>;
}

export function Notice({ kind = "error", children }: { kind?: "error" | "ok"; children: ReactNode }) {
  return (
    <p role={kind === "error" ? "alert" : "status"} className={`border-l-4 px-4 py-2 text-sm ${kind === "error" ? "border-red-700 bg-red-50 text-red-900" : "border-emerald-700 bg-emerald-50 text-emerald-900"}`}>
      {children}
    </p>
  );
}

export const th = "border-b border-slate-200 px-3 py-2 text-left text-xs font-bold tracking-wide text-slate-600 uppercase";
export const td = "border-b border-slate-100 px-3 py-2 align-top text-sm";

/** Loads data on mount, whenever `key` changes, and on reload(); keeps the last error for display. */
export function useLoad<T>(load: () => Promise<T>, key = "") {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  useEffect(() => {
    let live = true;
    loadRef.current()
      .then((d) => {
        if (live) {
          setData(d);
          setError(null);
        }
      })
      .catch((e: unknown) => {
        if (live) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      live = false;
    };
  }, [key, tick]);
  return { data, error, reload: () => setTick((t) => t + 1) };
}

/** Runs a write, reports its error, and calls onDone after success. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>, onDone?: () => void) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onDone?.();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, clear: () => setError(null) };
}
