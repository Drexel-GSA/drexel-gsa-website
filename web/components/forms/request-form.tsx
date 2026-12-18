"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";

/**
 * Co-sponsorship and feedback form. Posts to /api/requests (functions/api/requests.ts).
 * Shown only when the site is built with NEXT_PUBLIC_REQUESTS_ENABLED=true.
 * Cloudflare Turnstile runs when NEXT_PUBLIC_TURNSTILE_SITE_KEY is set.
 */
export const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";

type Kind = "cosponsor" | "feedback";
type State = { status: "idle" | "sending" | "sent" | "error"; message?: string; reference?: string | null };

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: { sitekey: string; callback: (t: string) => void; "expired-callback": () => void; theme?: string }) => string;
      reset: (id?: string) => void;
      remove?: (id: string) => void;
    };
  }
}

/** Cloudflare Turnstile widget. Remounting it (new `key`) gives a fresh challenge. */
export function Turnstile({ onToken }: { onToken: (token: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  });
  useEffect(() => {
    const el = ref.current;
    if (!SITE_KEY || !el) return;
    let widget: string | null = null;
    const mount = () => {
      if (!window.turnstile || widget !== null) return;
      widget = window.turnstile.render(el, {
        sitekey: SITE_KEY,
        callback: (t) => onTokenRef.current(t),
        "expired-callback": () => onTokenRef.current(""),
        theme: "light",
      });
    };
    if (window.turnstile) mount();
    else {
      const existing = document.querySelector<HTMLScriptElement>("script[data-turnstile]");
      const script = existing ?? Object.assign(document.createElement("script"), { src: "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", async: true });
      script.dataset.turnstile = "1";
      script.addEventListener("load", mount);
      if (!existing) document.head.append(script);
    }
    return () => {
      if (widget !== null) window.turnstile?.remove?.(widget);
    };
  }, []);
  return <div ref={ref} className="mt-6 min-h-16" />;
}

const input =
  "mt-1.5 block w-full border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus:border-drexel-blue focus:outline-2 focus:outline-offset-0 focus:outline-drexel-blue";

function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`block ${wide ? "sm:col-span-2" : ""}`}>
      <span className="font-semibold text-drexel-navy">{label}</span>
      {hint && <span className="ml-2 text-sm text-slate-600">{hint}</span>}
      {children}
    </label>
  );
}

export function RequestForm({ email }: { email: string }) {
  const [kind, setKind] = useState<Kind>("cosponsor");
  const [state, setState] = useState<State>({ status: "idle" });
  const [token, setToken] = useState("");
  const [challenge, setChallenge] = useState(0);
  const needsCheck = Boolean(SITE_KEY);
  const newChallenge = () => {
    setToken("");
    setChallenge((n) => n + 1);
  };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  const headingId = useId();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (needsCheck && !token) {
      setState({ status: "error", message: "Please complete the human check first." });
      return;
    }
    const form = e.currentTarget;
    const body = { ...Object.fromEntries(new FormData(form)), kind, turnstile_token: token };
    setState({ status: "sending" });
    try {
      const res = await fetch("/api/requests", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; reference?: string | null };
      if (!res.ok) throw new Error(data.error ?? `The form couldn't be sent (error ${res.status}).`);
      form.reset();
      newChallenge();
      setState({ status: "sent", reference: data.reference });
    } catch (err) {
      newChallenge();
      setState({ status: "error", message: err instanceof Error ? err.message : "The form couldn't be sent." });
    }
  };

  if (state.status === "sent") {
    return (
      <div role="status" className="border-l-4 border-drexel-gold bg-white p-6 shadow-sm">
        <p className="text-xl font-semibold text-drexel-navy">Thank you. We received your {kind === "cosponsor" ? "request" : "feedback"}.</p>
        {state.reference && <p className="mt-2 text-slate-700">Your reference number is <strong>{state.reference}</strong>. Mention it if you email us.</p>}
        {kind === "cosponsor" && <p className="mt-2 text-slate-700">The GSA board reviews co-sponsorship requests and will reply by email.</p>}
        <button type="button" onClick={() => setState({ status: "idle" })} className="mt-4 font-semibold text-drexel-blue underline">Send another</button>
      </div>
    );
  }

  const tab = (k: Kind, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={kind === k}
      onClick={() => {
        setKind(k);
        setState({ status: "idle" });
      }}
      className={`min-h-11 border-b-4 px-4 font-display text-lg font-bold tracking-wide uppercase ${kind === k ? "border-drexel-gold text-drexel-navy" : "border-transparent text-slate-600 hover:text-drexel-navy"}`}
    >
      {label}
    </button>
  );

  return (
    <form onSubmit={submit} aria-labelledby={headingId} className="relative border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h3 id={headingId} className="sr-only">Send a request to GSA</h3>
      <div role="tablist" aria-label="What would you like to send?" className="-mt-2 mb-6 flex flex-wrap gap-2 border-b border-slate-200">
        {tab("cosponsor", "Co-sponsor an event")}
        {tab("feedback", "Share feedback")}
      </div>

      {kind === "cosponsor" ? (
        <div className="grid gap-5 sm:grid-cols-2">
          <p className="text-slate-700 sm:col-span-2">
            For graduate student organizations planning an event open to all graduate students. Tier 3 and above organizations co-host one GSA event each year.
          </p>
          <Field label="Organization"><input name="org_name" required maxLength={150} className={input} autoComplete="organization" /></Field>
          <Field label="Event name"><input name="event_title" required maxLength={150} className={input} /></Field>
          <Field label="Your name"><input name="contact_name" required maxLength={100} className={input} autoComplete="name" /></Field>
          <Field label="Your Drexel email"><input name="contact_email" type="email" required maxLength={254} className={input} autoComplete="email" /></Field>
          <Field label="Event date"><input name="event_date" type="date" required min={today} className={input} /></Field>
          <Field label="Expected attendance" hint="optional"><input name="expected_attendance" type="number" min={1} max={20000} className={input} /></Field>
          <Field label="Funding requested from GSA" hint="optional, in dollars">
            <input name="funding_requested" type="number" min={0} max={50000} step="0.01" className={input} />
          </Field>
          <Field label="About the event" hint="audience, plan, budget, how GSA can help" wide>
            <textarea name="details" required minLength={20} maxLength={4000} rows={5} className={input} />
          </Field>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Your feedback or idea" wide>
            <textarea name="details" required minLength={10} maxLength={4000} rows={5} className={input} />
          </Field>
          <Field label="Your name" hint="optional"><input name="contact_name" maxLength={100} className={input} autoComplete="name" /></Field>
          <Field label="Email" hint="optional, if you'd like a reply"><input name="contact_email" type="email" maxLength={254} className={input} autoComplete="email" /></Field>
          <p className="text-sm text-slate-600 sm:col-span-2">
            Please don&apos;t include private details like student ID numbers or health information. For a personal matter, email {email}.
          </p>
        </div>
      )}

      {/* Bots fill this in; people never see it. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      {needsCheck && <Turnstile key={challenge} onToken={setToken} />}

      {state.status === "error" && (
        <p role="alert" className="mt-5 border-l-4 border-red-700 bg-red-50 px-4 py-3 text-red-900">{state.message}</p>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={state.status === "sending"}
          className="inline-flex min-h-12 items-center bg-drexel-navy px-7 font-display text-lg font-bold tracking-wide text-white uppercase hover:bg-drexel-blue disabled:opacity-60"
        >
          {state.status === "sending" ? "Sending…" : kind === "cosponsor" ? "Send request" : "Send feedback"}
        </button>
        <span className="text-sm text-slate-600">Only the GSA board sees what you send.</span>
      </div>
    </form>
  );
}
