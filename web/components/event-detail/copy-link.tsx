"use client";

import { useState } from "react";
import { LinkIcon } from "./icons";

/** Copies the current page URL; announces the result politely. */
export function CopyLink({ className = "" }: { className?: string }) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setState("done");
    } catch {
      setState("fail");
    }
    window.setTimeout(() => setState("idle"), 2500);
  };
  return (
    <button
      type="button"
      onClick={copy}
      className={`group inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-drexel-blue hover:text-drexel-navy ${className}`}
    >
      <LinkIcon />
      <span aria-live="polite" className="underline decoration-1 underline-offset-4 group-hover:decoration-2">
        {state === "done" ? "Link copied" : state === "fail" ? "Copy failed. Use the address bar" : "Copy event link"}
      </span>
    </button>
  );
}
