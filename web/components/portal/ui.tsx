"use client";

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode, type RefObject } from "react";
import { Icon } from "./icons";

export const inputCls =
  "mt-1.5 block min-h-11 w-full rounded-xl border border-slate-400/70 bg-white px-3.5 py-2 text-base text-slate-900 placeholder:text-slate-500 hover:border-slate-500 focus:border-drexel-blue focus:outline-2 focus:outline-offset-0 focus:outline-drexel-blue";

export function Button({ variant = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "danger" }) {
  const look =
    variant === "primary"
      ? "bg-drexel-navy text-white hover:bg-drexel-blue"
      : variant === "danger"
        ? "bg-red-50 text-red-800 hover:bg-red-100"
        : "bg-[#e6eef7] text-drexel-navy hover:bg-[#d3e1f0]";
  return <button type="button" {...props} className={`inline-flex min-h-11 items-center justify-center rounded-full px-5 text-[0.95rem] font-semibold transition-colors focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-drexel-blue disabled:opacity-50 ${look} ${className}`} />;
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
    <section className="min-w-0 rounded-3xl bg-[#f2f5f9] p-5 sm:p-7">
      <header className="flex flex-wrap items-center justify-between gap-3 pb-5">
        <h2 className="text-[1.6rem] font-semibold text-drexel-navy">{title}</h2>
        {actions}
      </header>
      {children}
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
  officer: "bg-white text-slate-800",
  inactive: "bg-slate-200 text-slate-600",
};

export function Chip({ value, label }: { value: string; label?: string }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-[0.82rem] font-semibold whitespace-nowrap capitalize ${chipColors[value] ?? "bg-white text-slate-700"}`}>{label ?? value}</span>;
}

export function Notice({ kind = "error", children }: { kind?: "error" | "ok"; children: ReactNode }) {
  return (
    <p role={kind === "error" ? "alert" : "status"} className={`rounded-2xl px-4 py-3 text-[0.95rem] ${kind === "error" ? "bg-red-100 text-red-950" : "bg-emerald-100 text-emerald-950"}`}>
      {children}
    </p>
  );
}

export const th = "border-b border-slate-300 px-3 py-2.5 text-left text-sm font-semibold text-slate-600";
export const td = "border-b border-slate-200 px-3 py-3.5 align-top text-[0.95rem]";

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

/** Keep native dialog focus containment, then return focus to the opener if it still exists. */
export function useModalFocus(ref: RefObject<HTMLDialogElement | null>) {
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    return () => {
      const active = document.activeElement;
      const shouldRestore = active === document.body || dialog.contains(active);
      if (dialog.open) dialog.close();
      if (shouldRestore && opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [ref]);
}

/** Backdrop events target the dialog; clicks within its padded area must not dismiss it. */
export function isDialogBackdrop(e: MouseEvent<HTMLDialogElement>) {
  if (e.target !== e.currentTarget) return false;
  const { left, right, top, bottom } = e.currentTarget.getBoundingClientRect();
  return e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom;
}

/** A large panel over the page. `guard` may stop it closing, for example while a form has unsaved changes. */
export function Sheet({ label, onClose, guard, children }: { label: string; onClose: () => void; guard?: () => boolean; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useModalFocus(box);
  const close = () => (!guard || guard()) && onClose();
  return (
    <dialog
      ref={box}
      aria-label={label}
      className="portal-sheet text-slate-900"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => isDialogBackdrop(e) && close()}
    >
      <div className="sticky top-4 z-10 flex h-0 justify-end pr-4">
        <button type="button" aria-label={`Close ${label}`} onClick={close} className="grid size-11 place-items-center rounded-full bg-white text-drexel-navy shadow-md hover:bg-slate-100">
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

