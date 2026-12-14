"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { navigation } from "@/components/chrome/navigation";

export function SiteNav() {
  const pathname = usePathname();
  // Remember the page the menu was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const isCurrent = (href: string) => Boolean(pathname?.startsWith(href));

  return (
    <nav aria-label="Main navigation" className="bg-drexel-navy-dark shadow-[0_2px_6px_rgba(0,0,0,0.25)]">
      <button
        type="button"
        className="absolute top-5 right-5 inline-flex min-h-11 items-center gap-2 border border-white/50 px-4 font-display text-lg font-semibold tracking-wide text-white uppercase group-data-[compact=true]:top-1.5 md:hidden"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpenOn(open ? null : pathname)}
      >
        {open ? "Close" : "Menu"}
        <span aria-hidden="true">{open ? "✕" : "☰"}</span>
      </button>

      <ul
        id={menuId}
        className={`${open ? "flex" : "hidden"} mx-auto max-h-[calc(100vh-4rem)] max-w-6xl flex-col overflow-y-auto px-5 pb-2 sm:px-8 md:flex md:max-h-none md:flex-row md:justify-center md:gap-2 md:overflow-visible md:pb-0`}
      >
        {navigation.map(({ href, label }) => {
          const current = isCurrent(href);
          return (
            <li key={href} className="border-t border-white/10 first:border-t-0 md:border-0">
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={`group/link relative flex min-h-12 items-center font-display text-lg font-bold tracking-wide uppercase hover:text-drexel-gold md:px-6 ${
                  current ? "text-drexel-gold" : "text-white"
                }`}
              >
                {label}
                <span
                  aria-hidden="true"
                  className={`absolute bottom-2 left-0 h-0.5 w-full origin-left bg-drexel-gold md:left-6 md:w-[calc(100%-3rem)] motion-safe:transition-transform motion-safe:duration-200 ${
                    current ? "scale-x-100" : "scale-x-0 group-hover/link:scale-x-100"
                  }`}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
