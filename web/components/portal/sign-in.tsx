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

/** Shown when nobody is signed in: a password form where that is switched on, otherwise a link back through Cloudflare Access. */
export function SignIn() {
  const [password, setPassword] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/session", { cache: "no-store" })
      .then((r) => r.json() as Promise<{ passwordLogin?: boolean }>)
      .then((r) => setPassword(r.passwordLogin === true))
      .catch(() => setPassword(false));
  }, []);

  if (password === null) return <p role="status" className="text-slate-600">Loading…</p>;
  if (!password) {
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
    <form method="post" onSubmit={submit} className="space-y-5 rounded-3xl bg-[#e9eff6] p-7">
      <p className="text-slate-700">Sign in with your board account.</p>
      <Field label="Email"><input className={inputCls} name="email" type="email" autoComplete="username" required /></Field>
      <Field label="Password"><input className={inputCls} name="password" type="password" autoComplete="current-password" required /></Field>
      {error && <Notice>{error}</Notice>}
      <Button type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
    </form>
  );
}

export function SignOut({ via }: { via: string }) {
  const cls = "text-drexel-blue underline";
  if (via === "password") {
    return <button type="button" className={cls} onClick={() => session("DELETE").then(() => window.location.reload(), () => window.alert("Couldn't sign out. Please try again."))}>Sign out</button>;
  }
  // Cloudflare Access ends the session at this path; it must be a full page load. returnTo brings people back to the
  // portal (its sign-in page) rather than the public home page, so signing in again lands in the portal.
  const out = () => {
    const back = encodeURIComponent(`${window.location.origin}/portal/`);
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- leaving the app for Cloudflare's sign-out, not an internal page
    window.location.assign(`/cdn-cgi/access/logout?returnTo=${back}`);
  };
  return <button type="button" className={cls} onClick={out}>Sign out</button>;
}
