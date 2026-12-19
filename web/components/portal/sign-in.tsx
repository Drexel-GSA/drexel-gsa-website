"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button, Field, inputCls, Notice } from "./ui";

async function session(method: "POST" | "DELETE", body?: unknown) {
  const res = await fetch("/api/session", {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
  });
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "That didn't work. Please try again.");
}

const NOTION_ERRORS: Record<string, string> = {
  workspace: "That Notion account isn't in the GSA workspace. Sign in with the account you use for GSA in Notion.",
  roster: "You signed in, but you aren't on the board roster yet. Ask a portal admin to add you.",
  cancelled: "Sign-in was cancelled.",
  expired: "That sign-in link expired. Please try again.",
  failed: "Notion sign-in didn't work. Please try again.",
  slow: "Too many sign-in attempts. Wait 15 minutes and try again.",
  nodb: "The portal database isn't connected yet.",
  off: "Notion sign-in isn't switched on here.",
};

/** Shown when nobody is signed in: Notion and/or a password form where those are switched on, otherwise a link back through Cloudflare Access. */
export function SignIn() {
  const [modes, setModes] = useState<{ password: boolean; notion: boolean; cloudflare: boolean; incomplete: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notionError] = useState(() => {
    if (typeof window === "undefined") return null;
    const q = new URLSearchParams(window.location.search);
    const msg = NOTION_ERRORS[q.get("signin") ?? ""];
    if (!msg) return null;
    const ws = q.get("ws");
    return ws ? `${msg} (You signed in through "${q.get("wsname") || "a workspace"}", ID ${ws}.)` : msg;
  });
  const password = modes?.password;

  useEffect(() => {
    fetch("/api/session", { cache: "no-store" })
      .then((r) => r.json() as Promise<{ passwordLogin?: boolean; notionLogin?: boolean; cloudflareAccess?: boolean; accessIncomplete?: boolean }>)
      .then((r) => setModes({ password: r.passwordLogin === true, notion: r.notionLogin === true, cloudflare: r.cloudflareAccess === true, incomplete:r.accessIncomplete===true }))
      .catch(() => setModes({ password: false, notion: false, cloudflare: false, incomplete:false }));
  }, []);

  if (modes === null) return <p role="status" className="text-slate-600">Loading…</p>;

  const notion = modes.notion ? (
    <div className="space-y-4 rounded-3xl bg-[#e9eff6] p-7">
      <p className="text-slate-700">Sign in with the Notion account you use in the GSA workspace.</p>
      {notionError && <Notice>{notionError}</Notice>}
      {/* A full page load: the server redirects to Notion. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/api/auth/notion/start" className="inline-flex items-center gap-3 rounded-full bg-black px-5 py-3 font-semibold text-white hover:bg-slate-800">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8.5 8v8M8.5 8l7 8M15.5 8v8" /></svg>
        Sign in with Notion
      </a>
      <p className="text-sm text-slate-600">
        Notion will ask which pages to share. The portal doesn&apos;t need any, so you can leave them all unchecked. We only read your name, email and workspace.
      </p>
    </div>
  ) : null;

  const cloudflare = modes.cloudflare ? <div className="space-y-3 rounded-3xl bg-[#e9eff6] p-7"><p className="text-slate-700">Sign in with Cloudflare Access using your authorized board account.</p>
    {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
    <a href="/portal/" className="inline-flex rounded-full bg-drexel-navy px-5 py-3 font-semibold text-white">Continue with Cloudflare Access</a></div> : null;
  if (modes.incomplete) return <Notice>Cloudflare Access configuration is incomplete. Contact the portal administrator.</Notice>;
  if (!password) {
    if (notion || cloudflare) return <div className="space-y-4">{cloudflare}{notion}</div>;
    return (
      <Notice>
        You aren&apos;t signed in, or your sign-in has expired.{" "}
        {/* A full page load, so Cloudflare Access can show its sign-in page. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="underline" href="/portal/">Sign in</a>.
      </Notice>
    );
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await session("POST", { email: form.get("email"), password: form.get("password") });
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };
  return (
    <div className="space-y-6">
    {notion}
    <form method="post" onSubmit={submit} className="space-y-5 rounded-3xl bg-[#e9eff6] p-7">
      <p className="text-slate-700">Sign in with your board account.</p>
      <Field label="Email"><input className={inputCls} name="email" type="email" autoComplete="username" required /></Field>
      <Field label="Password"><input className={inputCls} name="password" type="password" autoComplete="current-password" required /></Field>
      {error && <Notice>{error}</Notice>}
      <Button type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
    </form>
    </div>
  );
}

export function SignOut({ via }: { via: string }) {
  const cls = "text-drexel-blue underline";
  if (via === "password" || via === "notion") {
    return <button type="button" className={cls} onClick={() => session("DELETE").then(() => window.location.reload(), () => window.alert("Couldn't sign out. Please try again."))}>Sign out</button>;
  }
  // Cloudflare Access ends the session at this path; it must be a full page load.
  // eslint-disable-next-line @next/next/no-html-link-for-pages
  return <a className={cls} href="/cdn-cgi/access/logout">Sign out</a>;
}

