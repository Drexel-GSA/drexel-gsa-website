"use client";

import { useState } from "react";

export function CopyEmail({ email }: { email: string }) {
  const [status, setStatus] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setStatus("Copied");
    } catch {
      setStatus("Copy failed — select the address instead");
    }
    window.setTimeout(() => setStatus(""), 3000);
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={copy} className="min-h-11 border border-white px-4 font-semibold text-white hover:bg-white hover:text-drexel-navy">
        Copy email
      </button>
      <span aria-live="polite" role="status" className="text-sm font-semibold text-drexel-gold">{status}</span>
    </div>
  );
}
