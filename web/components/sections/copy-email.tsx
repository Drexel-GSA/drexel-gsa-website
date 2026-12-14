"use client";

import { useRef, useState } from "react";

export function CopyEmail({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number | undefined>(undefined);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setState("copied");
    } catch {
      setState("failed");
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 2500);
  };
  const copied = state === "copied";
  return (
    <div className="flex flex-wrap items-center gap-3">
      <a href={`mailto:${email}`} className="group inline-flex min-h-12 items-center gap-2 bg-drexel-gold px-6 font-semibold text-drexel-navy transition-colors hover:bg-white">
        Write an email
      </a>
      <button type="button" onClick={copy}
        className={`inline-flex min-h-12 items-center gap-2 border px-5 font-semibold transition-colors duration-200 ${copied ? "border-drexel-gold bg-drexel-gold/10 text-drexel-gold" : "border-white/60 text-white hover:border-white hover:bg-white hover:text-drexel-navy"}`}>
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
          {copied ? <path d="m4 10 4 4 8-8" className="motion-safe:animate-fade-up" /> : <><rect x="7" y="7" width="10" height="10" /><path d="M13 7V3H3v10h4" /></>}
        </svg>
        {copied ? "Copied!" : "Copy address"}
      </button>
      <span aria-live="polite" role="status" className="sr-only">{copied ? "Email address copied" : state === "failed" ? "Copy failed — select the address instead" : ""}</span>
      {state === "failed" && <span className="text-sm font-semibold text-drexel-gold">Copy failed — select the address instead</span>}
    </div>
  );
}
