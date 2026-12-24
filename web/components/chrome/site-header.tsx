"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { navigation } from "./navigation";
import { iconFor, SocialSvg } from "./social-icons";
import { StickyHeader } from "./sticky-header";

const container = "mx-auto w-full max-w-7xl px-5 sm:px-8";

/**
 * Site header: one shared container. Desktop (xl+) is a single row: seal + wordmark, primary nav,
 * then the DragonLink/Contact utility links. Below xl the nav moves into a full-height sheet.
 */
/** A checked social link (https only, with a label), prepared on the server. */
export type HeaderSocial = { label: string; href: string };

export function SiteHeader({ dragonLink, socials: links = [], alumni = false }: { dragonLink: string; socials?: HeaderSocial[]; alumni?: boolean }) {
  const socials = links.map((s) => ({ key: s.href, label: s.label, href: s.href, kind: iconFor(s.label, s.href) }));
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn !== null && openOn === pathname;
  const sheetId = useId();
  const sheetRef = useRef<HTMLDialogElement>(null);

  // Native modal dialogs make the background inert and constrain keyboard focus.
  // Close on route changes (including back/forward), resize and dismissal.
  useEffect(() => {
    if (!open) {
      if (sheetRef.current?.open) sheetRef.current.close();
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const mq = window.matchMedia("(min-width: 80rem)");
    const onMq = () => { if (mq.matches) sheetRef.current?.close(); };
    mq.addEventListener("change", onMq);
    return () => {
      document.body.style.overflow = prevOverflow;
      mq.removeEventListener("change", onMq);
    };
  }, [open]);

  const closeMenu = () => sheetRef.current?.close();
  const isCurrent = (href: string) => {
    const base = href.replace(/\/$/, "");
    return Boolean(pathname && (href === "/" ? pathname === "/" : pathname === base || pathname.startsWith(base + "/")));
  };

  return (
    <>
    {/* Desktop utility strip: scrolls away; the main header below stays pinned. */}
    <div className="hidden bg-drexel-navy-dark text-sm text-slate-300 xl:block">
      <div className={`${container} flex min-h-12 items-center justify-end gap-6`}>
        <ul className="flex items-center gap-5">
          {alumni && <li><Link href="/alumni/" aria-current={isCurrent("/alumni/") ? "page" : undefined} className="inline-flex min-h-11 items-center hover:text-drexel-gold">Alumni</Link></li>}
          <li><Link href="/campus-map/" aria-current={isCurrent("/campus-map/") ? "page" : undefined} className="inline-flex min-h-11 items-center hover:text-drexel-gold">Campus map</Link></li>
          <li><Link href="/governance/" aria-current={isCurrent("/governance/") ? "page" : undefined} className="inline-flex min-h-11 items-center hover:text-drexel-gold">Constitution &amp; bylaws</Link></li>
          <li><a href={dragonLink} className="inline-flex min-h-11 items-center hover:text-drexel-gold">DragonLink</a></li>
        </ul>
        {socials.length > 0 && (
          <ul className="flex items-center gap-1 border-l border-white/15 pl-4" aria-label="GSA on social media">
            {socials.map((s) => (
              <li key={s.key}>
                <a href={s.href} className="inline-flex size-11 items-center justify-center text-slate-200 hover:bg-white/10 hover:text-drexel-gold motion-safe:transition-colors" aria-label={s.label} title={s.label}>
                  <SocialSvg kind={s.kind} className="size-[1.15rem]" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
    <StickyHeader>
      <div className="relative z-10 border-b-4 border-drexel-gold bg-drexel-navy bg-[linear-gradient(100deg,var(--color-drexel-blue),var(--color-drexel-navy)_55%,var(--color-drexel-navy-dark))]">
        <div className={`${container} flex items-center gap-3 py-3 group-data-[compact=true]:py-1.5 motion-safe:transition-[padding] motion-safe:duration-300`}>
          <Link href="/" className="group/brand flex min-h-11 min-w-0 items-center gap-3 sm:gap-4" aria-label="Drexel Graduate Student Association, home">
            <Image
              src="/gsa-seal.png"
              alt=""
              width={72}
              height={72}
              priority
              unoptimized
              className="h-12 w-12 shrink-0 group-data-[compact=true]:h-10 group-data-[compact=true]:w-10 sm:h-16 sm:w-16 motion-safe:transition-[width,height,transform] motion-safe:duration-300 motion-safe:group-hover/brand:rotate-[-8deg]"
            />
            <span className="min-w-0">
              <span className="block font-display text-[1.35rem] leading-[0.95] font-bold tracking-wide uppercase group-data-[compact=true]:text-lg sm:text-3xl sm:group-data-[compact=true]:text-2xl xl:text-lg xl:whitespace-nowrap 2xl:text-xl motion-safe:transition-[font-size] motion-safe:duration-300">
                Graduate Student Association
              </span>
              <span className="mt-1 block font-display text-xs font-semibold tracking-[0.22em] text-drexel-gold uppercase sm:text-sm group-data-[compact=true]:hidden">
                Drexel University
              </span>
            </span>
          </Link>

          <nav aria-label="Main navigation" className="ml-auto hidden xl:block">
            <ul className="flex items-center">
              {navigation.map(({ href, label }) => {
                const current = isCurrent(href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={current ? "page" : undefined}
                      className={`group/link relative flex min-h-11 items-center px-2.5 font-display text-[0.95rem] font-bold whitespace-nowrap 2xl:text-lg tracking-wide uppercase hover:text-drexel-gold 2xl:px-3 ${current ? "text-drexel-gold" : "text-white"}`}
                    >
                      {label}
                      <span
                        aria-hidden="true"
                        className={`absolute right-2.5 bottom-1 left-2.5 h-0.5 origin-left bg-drexel-gold 2xl:right-3 2xl:left-3 motion-safe:transition-transform motion-safe:duration-300 ${current ? "scale-x-100" : "scale-x-0 group-hover/link:scale-x-100"}`}
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <ul className="hidden items-center gap-2 border-l border-white/20 pl-3 text-sm xl:flex">
            <li>
              <Link className="inline-flex min-h-11 items-center border border-white/40 px-4 font-semibold text-white hover:border-drexel-gold hover:bg-drexel-gold hover:text-drexel-navy motion-safe:transition-colors" href="/contact/" aria-current={isCurrent("/contact/") ? "page" : undefined}>Contact</Link>
            </li>
          </ul>

          <button
            type="button"
            className="ml-auto inline-flex min-h-11 shrink-0 items-center gap-2 border border-white/50 px-3 font-display text-lg font-semibold tracking-wide text-white uppercase hover:border-drexel-gold xl:hidden"
            aria-expanded={open}
            aria-controls={sheetId}
            aria-haspopup="dialog"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => { if (!sheetRef.current?.open) { sheetRef.current?.showModal(); setOpenOn(pathname); } }}
          >
            <span aria-hidden="true" className="inline">Menu</span>
            <span aria-hidden="true" className="relative block h-4 w-5">
              <span className={`absolute left-0 h-0.5 w-5 bg-current motion-safe:transition-transform motion-safe:duration-300 ${open ? "top-[7px] rotate-45" : "top-0"}`} />
              <span className={`absolute top-[7px] left-0 h-0.5 w-5 bg-current motion-safe:transition-opacity ${open ? "opacity-0" : ""}`} />
              <span className={`absolute left-0 h-0.5 w-5 bg-current motion-safe:transition-transform motion-safe:duration-300 ${open ? "top-[7px] -rotate-45" : "top-[14px]"}`} />
            </span>
          </button>
        </div>
      </div>

      <dialog
        ref={sheetRef}
        id={sheetId}
        aria-labelledby={sheetId + "-title"}
        onClose={() => setOpenOn(null)}
        onClick={(event) => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && (event.target as Element).closest("a")) closeMenu(); }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-drexel-navy-dark text-white backdrop:bg-drexel-navy-dark/80"
      >
        <div className={`${container} sticky top-0 z-10 flex min-h-16 items-center justify-between gap-4 border-b border-white/15 bg-drexel-navy-dark py-3`}>
          <h2 id={sheetId + "-title"} className="text-2xl font-bold text-white">Site menu</h2>
          <button type="button" onClick={closeMenu} className="flex min-h-11 items-center gap-2 border border-white/50 px-3 font-semibold text-white hover:border-drexel-gold">
            Close <span aria-hidden="true">×</span>
          </button>
        </div>
        <nav aria-label="Main navigation" className={`${container} flex min-h-[calc(100dvh-4rem)] flex-col pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]`}>
          <ul>
            {[{ href: "/", label: "Home" }, ...navigation].map(({ href, label }, i) => {
              const current = isCurrent(href);
              return (
                <li key={href} className="border-b border-white/10 motion-safe:animate-fade-up" style={{ animationDelay: `${60 + i * 50}ms` }}>
                  <Link
                    href={href}
                    aria-current={current ? "page" : undefined}
                    className={`group/m flex min-h-16 items-center justify-between gap-3 font-display text-3xl font-bold tracking-wide uppercase ${current ? "text-drexel-gold" : "text-white hover:text-drexel-gold"}`}
                  >
                    {label}
                    <span aria-hidden="true" className="text-drexel-gold motion-safe:transition-transform group-hover/m:translate-x-1">→</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="mt-auto grid grid-cols-2 gap-3 pt-8 motion-safe:animate-fade-up" style={{ animationDelay: "340ms" }}>
            <a href={dragonLink} className="inline-flex min-h-12 items-center justify-center border border-white/40 font-semibold text-white hover:border-drexel-gold">DragonLink</a>
            <Link href="/contact/" className="inline-flex min-h-12 items-center justify-center bg-drexel-gold font-semibold text-drexel-navy hover:bg-white">Contact</Link>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4 text-sm motion-safe:animate-fade-up" style={{ animationDelay: "400ms" }}>
            <div className="flex flex-wrap gap-x-4">
              {alumni && <Link href="/alumni/" aria-current={isCurrent("/alumni/") ? "page" : undefined} className="inline-flex min-h-11 items-center text-slate-200 underline underline-offset-4">Alumni</Link>}
              <Link href="/campus-map/" aria-current={isCurrent("/campus-map/") ? "page" : undefined} className="inline-flex min-h-11 items-center text-slate-200 underline underline-offset-4">Campus map</Link>
              <Link href="/governance/" aria-current={isCurrent("/governance/") ? "page" : undefined} className="inline-flex min-h-11 items-center text-slate-200 underline underline-offset-4">Constitution &amp; bylaws</Link>
            </div>
            {socials.length > 0 && (
              <ul className="flex gap-1" aria-label="GSA on social media">
                {socials.map((s) => (
                  <li key={s.key}>
                    <a href={s.href} aria-label={s.label} className="inline-flex size-11 items-center justify-center border border-white/25 text-white hover:border-drexel-gold hover:text-drexel-gold">
                      <SocialSvg kind={s.kind} className="size-5" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </nav>
      </dialog>
    </StickyHeader>
    </>
  );
}
