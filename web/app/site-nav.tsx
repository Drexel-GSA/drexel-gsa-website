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
  const setOpen = (next: boolean | ((v: boolean) => boolean)) =>
    setOpenOn((prev) => {
      const value = typeof next === "function" ? next(prev === pathname) : next;
      return value ? pathname : null;
    });
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const linkClass = (href: string) =>
    `inline-flex min-h-11 items-center font-semibold hover:underline ${
      pathname?.startsWith(href) ? "underline decoration-drexel-gold decoration-2 underline-offset-8" : ""
    }`;

  return (
    <nav aria-label="Main navigation">
      <button
        type="button"
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-4 font-semibold md:hidden"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? "Close" : "Menu"}
        <span aria-hidden="true">{open ? "✕" : "☰"}</span>
      </button>

      <ul id={menuId} className={`${open ? "flex" : "hidden"} absolute inset-x-0 top-full z-20 flex-col border-b border-slate-200 bg-white px-5 pb-3 shadow-md md:static md:flex md:flex-row md:gap-6 md:border-0 md:p-0 md:shadow-none`}>
        {navigation.map(({ href, label }) => (
          <li key={href} className="border-t border-slate-100 first:border-t-0 md:border-0">
            <Link
              href={href}
              className={`${linkClass(href)} w-full text-base md:w-auto md:text-sm`}
              aria-current={pathname?.startsWith(href) ? "page" : undefined}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
