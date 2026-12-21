"use client";

import Image from "next/image";
import { useEffect, useState, type ReactNode, type RefObject } from "react";
import type { Section } from "./home-data";
import { Icon, type IconName } from "./icons";

export type NavigationItem = { id: Section & IconName; label: string; count?:number };
type NavigationProps = {
  menu: NavigationItem[];
  current: Section;
  go: (id: Section) => void;
  account: ReactNode;
};

const groups: { label: string; ids: Section[] }[] = [
  { label: "Workspace", ids: ["home", "calendar", "plans", "requests"] },
  { label: "Team & knowledge", ids: ["team", "departments", "training", "resources", "library"] },
  { label: "Operations", ids: ["finance", "inventory", "website", "emails"] },
  { label: "Administration", ids: ["votes", "manage", "access-control"] },
];
const primary: Section[] = ["home", "calendar", "plans", "team"];
const focusRing = "focus-visible:outline-2 focus-visible:outline-drexel-gold focus-visible:outline-offset-2";

function itemsInOrder(menu: NavigationItem[], ids: Section[]) {
  return ids.flatMap(id => menu.filter(item => item.id === id));
}

function NavigationLinks({ menu, current, go }: Pick<NavigationProps, "menu" | "current" | "go">) {
  // Input is already filtered by the portal's permission model. Never introduce a page here.
  const grouped = groups.map(group => ({ ...group, items: itemsInOrder(menu, group.ids) }));
  const other = menu.filter(item => !groups.some(group => group.ids.includes(item.id)));
  if (other.length) grouped.push({ label: "Other pages", ids: other.map(item => item.id), items: other });
  return grouped.filter(group => group.items.length).map(group => (
    <div key={group.label} className="mb-4 last:mb-0">
      <p className="mb-1 px-3 text-xs font-semibold tracking-wide text-slate-300">{group.label}</p>
      <ul className="space-y-1">
        {group.items.map(item => {
          const active = current === item.id;
          return <li key={item.id}>
            <a href={`#${item.id}`} aria-current={active ? "page" : undefined}
              onClick={e => { if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return; e.preventDefault(); go(item.id); }}
              className={`flex min-h-11 items-center gap-3 rounded-xl border-l-[3px] px-3 py-2 text-[1rem] leading-tight transition-colors ${focusRing} ${active ? "border-drexel-gold bg-white font-semibold text-drexel-navy" : "border-transparent text-slate-100 hover:bg-white/10"}`}>
              <Icon name={item.id} className="size-5" />
              <span className="min-w-0 break-words">{item.label}</span>{!!item.count&&<span aria-label={item.count+" outstanding"} className="ml-auto rounded-full bg-drexel-gold px-2 py-0.5 text-xs font-bold text-drexel-navy">{item.count}</span>}
            </a>
          </li>;
        })}
      </ul>
    </div>
  ));
}

export function DesktopNavigation({ menu, current, go, account }: NavigationProps) {
  return (
    <aside aria-label="Board portal sidebar" className="sticky top-0 hidden h-dvh min-h-0 flex-col bg-drexel-navy-dark [@media(max-height:480px)]:overflow-y-auto px-3 py-4 text-white lg:flex">
      <a href="#home" onClick={e => { if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return; e.preventDefault(); go("home"); }} className={`flex shrink-0 items-center gap-3 rounded-xl px-2 py-2 text-lg leading-tight font-semibold ${focusRing}`}>
        <Image src="/gsa-seal.png" alt="" width={44} height={44} unoptimized priority />
        <span>GSA board portal</span>
      </a>
      <nav aria-label="Portal sections" className="my-4 min-h-0 flex-1 overflow-y-auto overscroll-contain [@media(max-height:480px)]:overflow-visible [@media(max-height:480px)]:flex-none px-1 py-1 [scrollbar-width:thin] [scrollbar-color:#64748b_transparent]">
        <NavigationLinks menu={menu} current={current} go={go} />
      </nav>
      <div className="shrink-0 border-t border-white/15 pt-3">{account}</div>
    </aside>
  );
}

export function MobileNavigation({ menu, current, go, account, dialogRef }: NavigationProps & { dialogRef: RefObject<HTMLDialogElement | null> }) {
  const [open, setOpen] = useState(false);
  const main = itemsInOrder(menu, primary);
  const remaining = menu.filter(m => !primary.includes(m.id));
  const activeMore = remaining.some(m => m.id === current);
  const currentLabel = remaining.find(m => m.id === current)?.label;
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const close = () => { if (desktop.matches && dialogRef.current?.open) dialogRef.current.close(); };
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, [dialogRef]);
  const choose = (id: Section) => { dialogRef.current?.close(); go(id); };
  const thumb = (active: boolean) => `relative flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-center text-[0.8rem] leading-tight font-semibold ${focusRing} ${active ? "bg-white/15 text-white before:absolute before:top-0 before:h-[3px] before:w-8 before:rounded-full before:bg-drexel-gold" : "text-slate-300 hover:bg-white/10"}`;
  return (
    <>
      <nav aria-label="Portal shortcuts" className="fixed inset-x-0 bottom-0 z-40 flex gap-1 border-t border-white/15 bg-drexel-navy-dark px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] lg:hidden">
        {main.map(item => (
          <a key={item.id} href={`#${item.id}`} aria-current={current === item.id ? "page" : undefined} onClick={e => { if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return; e.preventDefault(); go(item.id); }} className={thumb(current === item.id)}>
            <Icon name={item.id} className="size-5" />
            <span>{item.label}</span>
          </a>
        ))}
        <button type="button" aria-haspopup="dialog" aria-expanded={open} aria-controls="portal-mobile-menu" aria-label={activeMore ? `Menu, current section ${currentLabel}` : "Menu and account"} className={thumb(activeMore || open)} onClick={() => { if (!dialogRef.current?.open) { dialogRef.current?.showModal(); setOpen(true); } }}>
          <Icon name="more" className="size-5" />Menu{remaining.some(m=>!!m.count)&&<span aria-hidden="true" className="absolute top-1 right-1 rounded-full bg-drexel-gold px-1.5 text-xs text-drexel-navy">{remaining.reduce((sum,m)=>sum+(m.count??0),0)}</span>}
        </button>
      </nav>
      <dialog id="portal-mobile-menu" ref={dialogRef} aria-labelledby="portal-mobile-menu-title" onClose={() => setOpen(false)} onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }} className="mb-0! max-h-[calc(100dvh-1rem)] w-full max-w-none! overflow-y-auto overscroll-contain rounded-t-3xl bg-drexel-navy-dark text-white lg:hidden">
        <div className="flex min-h-0 flex-col px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/15 bg-drexel-navy-dark py-3">
            <h2 id="portal-mobile-menu-title" className="text-xl font-semibold text-white">Menu & account</h2>
            <button type="button" aria-label="Close menu" className={`grid size-11 place-items-center rounded-full bg-white/10 hover:bg-white/20 ${focusRing}`} onClick={() => dialogRef.current?.close()}><Icon name="close" /></button>
          </header>
          {remaining.length > 0 && <nav aria-label="More portal sections" className="py-4"><NavigationLinks menu={remaining} current={current} go={choose} /></nav>}
          <div className="border-t border-white/15 pt-4">{account}</div>
        </div>
      </dialog>
    </>
  );
}
