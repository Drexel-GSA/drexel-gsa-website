"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Privacy-friendly visit and click counting for the public site (see functions/api/hit.ts).
 * No cookies or local storage. Skipped when the browser sends Do Not Track or Global Privacy Control.
 * Counts page views, and clicks on registration, outbound, social, email, phone and download links,
 * plus any element marked data-track="Label".
 */
const SOCIAL = /(^|\.)(instagram\.com|linkedin\.com|facebook\.com|linktr\.ee|x\.com|twitter\.com|tiktok\.com|youtube\.com)$/i;
const REGISTER = /dragonlink|campuslabs\.com|forms\.gle|forms\.office\.com|forms\.microsoft\.com|docs\.google\.com\/forms|eventbrite|tickets?|register|rsvp|signup|sign-up|apply/i;

function optedOut() {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
  return n.globalPrivacyControl === true || n.doNotTrack === "1" || n.msDoNotTrack === "1" || (window as Window & { doNotTrack?: string }).doNotTrack === "1";
}

function send(data: Record<string, string>) {
  const body = JSON.stringify(data);
  try {
    if (navigator.sendBeacon?.("/api/hit", new Blob([body], { type: "text/plain" }))) return;
  } catch {
    /* fall through */
  }
  void fetch("/api/hit", { method: "POST", body, keepalive: true, headers: { "content-type": "text/plain" } }).catch(() => {});
}

function classify(a: HTMLAnchorElement): string | null {
  const href = a.getAttribute("href") ?? "";
  if (/^mailto:/i.test(href)) return "email";
  if (/^tel:/i.test(href)) return "phone";
  let url: URL;
  try {
    url = new URL(a.href, location.href);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol)) return null;
  const text = `${a.textContent ?? ""} ${a.getAttribute("aria-label") ?? ""}`;
  if (url.host === location.host) {
    if (/\.(pdf|ics|docx?|xlsx?|pptx?|zip)$/i.test(url.pathname) || a.hasAttribute("download")) return "download";
    return a.dataset.track ? "cta" : null;
  }
  if (SOCIAL.test(url.hostname)) return "social";
  if (REGISTER.test(url.href) || REGISTER.test(text)) return "register";
  return "outbound";
}

export function Analytics() {
  const path = usePathname();
  const first = useRef(true);

  useEffect(() => {
    if (optedOut()) return;
    send({ t: "view", p: location.pathname, r: first.current ? document.referrer : "" });
    first.current = false;
  }, [path]);

  useEffect(() => {
    if (optedOut()) return;
    const onClick = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (!el) return;
      const a = el.closest("a[href]") as HTMLAnchorElement | null;
      const tracked = el.closest("[data-track]") as HTMLElement | null;
      const kind = a ? classify(a) : tracked ? "cta" : null;
      if (!kind) return;
      const label = (tracked?.dataset.track || a?.getAttribute("aria-label") || (a ?? tracked)?.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80);
      send({ t: "click", p: location.pathname, k: kind, h: a ? (a.getAttribute("href") ?? "") : location.pathname, l: label });
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return null;
}
