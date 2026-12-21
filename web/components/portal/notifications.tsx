"use client";

import { useEffect, useRef, useState } from "react";
import { api, when } from "./api";
import type { Section } from "./home-data";
import { Icon } from "./icons";
import { Button } from "./ui";

export type Note = { id: number; kind: string; title: string; body: string | null; section: string | null; created_at: string; read_at: string | null };
export type Waiting = { id: number; doc_id: string; section: string; title: string; requested_at: string; requested_by: string | null };
export type RequestCounts = {cosponsor?:number;feedback?:number;lounge?:number;equipment?:number;returns?:number};
type Data = { requestCounts?:RequestCounts; notifications: Note[]; unread: number; waiting: Waiting[] };

/** Polls once a minute while the tab is visible. */
export function useNotifications(accessKey = "") {
  const [data, setData] = useState<{ key: string; value: Data } | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    const load = () => document.visibilityState === "visible" && api<Data>("/notifications").then((d) => live && setData({key: accessKey, value: d})).catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    document.addEventListener("visibilitychange", load);
    return () => {
      live = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", load);
    };
  }, [tick, accessKey]);
  return { data: data?.key === accessKey ? data.value : null, reload: () => setTick((x) => x + 1) };
}

export function Bell({ data, reload, go, dark }: { data: Data | null; reload: () => void; go: (s: Section) => void; dark?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const unread = data?.unread ?? 0;
  const markAll = () => api("/notifications", { method: "POST", body: {} }).then(reload, () => {});
  const openNote = (n: Note) => {
    if (!n.read_at) api("/notifications", { method: "POST", body: { ids: [n.id] } }).then(reload, () => {});
    setOpen(false);
    if (n.section === "website" || n.section === "calendar") go(n.section as Section);
  };
  return (
    <div ref={box} className="relative">
      <button type="button" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} aria-expanded={open} onClick={() => setOpen(!open)}
        className={`relative grid size-12 place-items-center rounded-full transition-colors ${dark ? "bg-white/12 text-white hover:bg-white/20" : "bg-[#e9eff6] text-drexel-navy hover:bg-[#dbe5f0]"}`}>
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2.200 2.200 0 0 0 4 0" /></svg>
        {unread > 0 && <span className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-red-600 px-1 text-xs font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label="Notifications" className="absolute right-0 z-50 mt-2 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-3xl bg-white text-slate-900 shadow-2xl ring-1 ring-slate-200">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
            <p className="font-semibold text-drexel-navy">Notifications</p>
            {unread > 0 && <button type="button" className="text-sm font-semibold text-drexel-blue underline" onClick={markAll}>Mark all read</button>}
          </div>
          <ul className="max-h-[60vh] overflow-y-auto">
            {!data?.notifications.length && <li className="px-5 py-6 text-slate-600">Nothing yet. You&apos;ll see review requests, published drafts, new tasks and leads here.</li>}
            {data?.notifications.map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => openNote(n)} className={`flex w-full gap-3 px-5 py-3 text-left hover:bg-slate-50 ${n.read_at ? "" : "bg-sky-50/60"}`}>
                  <span aria-hidden="true" className={`mt-2 size-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-drexel-blue"}`} />
                  <span className="min-w-0">
                    <span className="block font-semibold">{n.title}</span>
                    {n.body && <span className="block text-sm text-slate-600">{n.body}</span>}
                    <span className="block text-xs text-slate-500">{when(n.created_at)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Home page card for Communications and admins: drafts waiting to be published. */
export function WaitingCard({ waiting, go }: { waiting: Waiting[]; go: (s: Section) => void }) {
  if (!waiting.length) return null;
  return (
    <div className="bg-drexel-navy px-5 pt-6 sm:px-8 lg:px-10">
    <section className="rounded-3xl bg-drexel-gold p-5 text-drexel-navy">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl font-semibold"><Icon name="website" />{waiting.length} website {waiting.length === 1 ? "change is" : "changes are"} waiting for you to publish</h2>
        <Button onClick={() => go("website")}>Review now</Button>
      </div>
      <ul className="mt-3 space-y-1 text-[0.95rem]">
        {waiting.slice(0, 5).map((w) => <li key={w.id}><strong>{w.title}</strong> · from {w.requested_by ?? "a board member"} · {when(w.requested_at)}</li>)}
      </ul>
    </section>
    </div>
  );
}
