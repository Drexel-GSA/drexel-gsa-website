"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";

const navigation = [
  { href: "/events/", label: "Events" },
  { href: "/about/", label: "About" },
  { href: "/resources/", label: "Resources" },
  { href: "/organizations/", label: "Organizations" },
  { href: "/get-involved/", label: "Get Involved" },
];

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
        className="absolute top-5 right-5 inline-flex min-h-11 items-center gap-2 border border-white/50 px-4 font-display text-lg font-semibold tracking-wide text-white uppercase md:hidden"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpenOn(open ? null : pathname)}
      >
        {open ? "Close" : "Menu"}
        <span aria-hidden="true">{open ? "✕" : "☰"}</span>
      </button>

      <ul
        id={menuId}
        className={`${open ? "flex" : "hidden"} mx-auto max-w-6xl flex-col px-5 pb-2 sm:px-8 md:flex md:flex-row md:justify-center md:gap-2 md:pb-0`}
      >
        {navigation.map(({ href, label }) => (
          <li key={href} className="border-t border-white/10 first:border-t-0 md:border-0">
            <Link
              href={href}
              aria-current={isCurrent(href) ? "page" : undefined}
              className={`flex min-h-12 items-center font-display text-lg font-bold tracking-wide uppercase hover:text-drexel-gold md:px-6 ${
                isCurrent(href) ? "text-drexel-gold" : "text-white"
              }`}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
