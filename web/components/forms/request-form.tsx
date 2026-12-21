"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";

/**
 * Co-sponsorship and feedback form. Posts to /api/requests (functions/api/requests.ts).
 * Shown only when the site is built with NEXT_PUBLIC_REQUESTS_ENABLED=true.
 * Cloudflare Turnstile runs when NEXT_PUBLIC_TURNSTILE_SITE_KEY is set.
 */
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";

type Kind = "cosponsor" | "feedback" | "lounge" | "equipment";
type Options = { items: { id: number; name: string; category: string | null; quantity: number }[]; busy: { starts_at: string; ends_at: string }[] };
const SPACE = new Set<Kind>(["lounge", "equipment"]);
const KINDS: readonly Kind[] = ["cosponsor", "lounge", "equipment", "feedback"];
const at = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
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
function Turnstile({ onToken }: { onToken: (token: string) => void }) {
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
  const sending = useRef(false);
  useEffect(() => {
    // Deep links (e.g. Get Involved's "Send feedback") select the corresponding form.
    const fromHash = () => {
      const next = KINDS.find((k) => window.location.hash === `#request-${k}`);
      if (next && !sending.current) {
        setKind(next);
        setState({ status: "idle" });
      }
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);
  const [token, setToken] = useState("");
  const [challenge, setChallenge] = useState(0);
  const needsCheck = Boolean(SITE_KEY);
  const newChallenge = () => {
    setToken("");
    setChallenge((n) => n + 1);
  };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  const [options, setOptions] = useState<Options | null>(null);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [optionsError, setOptionsError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!SPACE.has(kind) || options) return;
    const abort = new AbortController();
    fetch("/api/space-requests/options", { signal: abort.signal })
      .then((r) => {
        if (!r.ok) throw new Error("Availability could not be loaded.");
        return r.json() as Promise<Options>;
      })
      .then((data) => { if (!abort.signal.aborted) { setOptions(data); setOptionsError(false); } })
      .catch(() => { if (!abort.signal.aborted) setOptionsError(true); });
    return () => abort.abort();
  }, [kind, options, attempt]);
  const headingId = useId();
  const fieldsId = useId();
  const retryOptions = () => { setOptionsError(false); setAttempt((n) => n + 1); };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending.current) return;
    if (needsCheck && !token) {
      setState({ status: "error", message: "Please complete the human check first." });
      return;
    }
    const form = e.currentTarget;
    const fields = new FormData(form);
    if (SPACE.has(kind) && String(fields.get("ends_at") ?? "") <= String(fields.get("starts_at") ?? "")) {
      setState({ status: "error", message: "Choose an end or return time after the start or pick-up time." });
      return;
    }
    const items = Object.entries(qty).filter(([, n]) => n > 0).map(([id, n]) => ({ item_id: Number(id), qty: n }));
    if (kind === "equipment" && !items.length) {
      setState({ status: "error", message: "Pick at least one item to borrow." });
      return;
    }
    const body = { ...Object.fromEntries(fields), kind, turnstile_token: token, ...(kind === "equipment" ? { items } : {}) };
    sending.current = true;
    setState({ status: "sending" });
    try {
      const res = await fetch(SPACE.has(kind) ? "/api/space-requests" : "/api/requests", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; reference?: string | null };
      if (!res.ok) throw new Error(data.error ?? `The form couldn't be sent (error ${res.status}).`);
      form.reset();
      setQty({});
      newChallenge();
      setState({ status: "sent", reference: data.reference });
    } catch (err) {
      newChallenge();
      setState({ status: "error", message: err instanceof Error ? err.message : "The form couldn't be sent." });
    } finally {
      sending.current = false;
    }
  };

  if (state.status === "sent") {
    return (
      <div role="status" className="border-l-4 border-drexel-gold bg-white p-6 shadow-sm">
        <p className="text-xl font-semibold text-drexel-navy">Thank you. We received your {kind === "feedback" ? "feedback" : "request"}.</p>
        {state.reference && <p className="mt-2 text-slate-700">Your reference number is <strong>{state.reference}</strong>. Mention it if you email us.</p>}
        {kind === "cosponsor" && <p className="mt-2 text-slate-700">The GSA board reviews co-sponsorship requests and will reply by email.</p>}
        {SPACE.has(kind) && <p className="mt-2 text-slate-700">The GSA Student Life team will confirm by email. It isn&apos;t booked until they do.</p>}
        <button type="button" onClick={() => setState({ status: "idle" })} className="mt-4 font-semibold text-drexel-blue underline">Send another</button>
      </div>
    );
  }

  const choice = (k: Kind, label: string) => (
    <button
      type="button"
      id={`request-${k}`}
      aria-pressed={kind === k}
      aria-controls={fieldsId}
      disabled={state.status === "sending"}
      onClick={() => {
        if (sending.current) return;
        setKind(k);
        setState({ status: "idle" });
        if (window.location.hash.startsWith("#request")) history.replaceState(null, "", `#request-${k}`);
      }}
      className={`min-h-11 scroll-mt-28 border-b-4 px-4 font-display text-lg font-bold tracking-wide uppercase focus-visible:outline-2 focus-visible:outline-drexel-blue disabled:opacity-60 ${kind === k ? "border-drexel-gold text-drexel-navy" : "border-transparent text-slate-600 hover:text-drexel-navy"}`}
    >
      {label}
    </button>
  );

  return (
    <form onSubmit={submit} aria-labelledby={headingId} aria-busy={state.status === "sending"} className="relative border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h3 id={headingId} className="sr-only">Send a request to GSA</h3>
      <div role="group" aria-label="What would you like to send?" className="-mt-2 mb-6 flex flex-wrap gap-2 border-b border-slate-200">
        {choice("cosponsor", "Co-sponsor an event")}
        {choice("lounge", "Book the GSA Lounge")}
        {choice("equipment", "Borrow equipment")}
        {choice("feedback", "Share feedback")}
      </div>
      <fieldset id={fieldsId} key={kind} disabled={state.status === "sending"}>
      <legend className="sr-only">Request details</legend>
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
      ) : SPACE.has(kind) ? (
        <div className="grid gap-5 sm:grid-cols-2">
          <p className="text-slate-700 sm:col-span-2">
            {kind === "lounge"
              ? "For Drexel student organizations. The Graduate Student Lounge is in the Main Building (3141 Chestnut St), Room 010A, lower level. Ask at least 3 days ahead, for up to 12 hours."
              : "For Drexel student organizations. Borrow GSA equipment for up to 14 days. Ask at least 3 days ahead; pick-up and return are arranged by email."}
          </p>
          <Field label="Organization"><input name="org_name" required maxLength={150} className={input} autoComplete="organization" /></Field>
          <Field label="Your name"><input name="contact_name" required maxLength={100} className={input} autoComplete="name" /></Field>
          <Field label="Your Drexel email"><input name="contact_email" type="email" required maxLength={254} className={input} autoComplete="email" /></Field>
          <Field label={kind === "lounge" ? "Expected attendance" : "Number of people at your event"} hint="optional"><input name="attendance" type="number" min={1} max={500} className={input} /></Field>
          <Field label={kind === "lounge" ? "Starts" : "Pick up"} hint="Philadelphia time (ET)"><input name="starts_at" type="datetime-local" required min={`${today}T00:00`} className={input} /></Field>
          <Field label={kind === "lounge" ? "Ends" : "Return"} hint="Philadelphia time (ET)"><input name="ends_at" type="datetime-local" required min={`${today}T00:00`} className={input} /></Field>
          {optionsError && !options && (
            <div role="alert" className="rounded border border-amber-600 bg-amber-50 p-3 text-sm text-amber-950 sm:col-span-2">
              Availability could not be loaded. {kind === "lounge" ? "You can still request a time; staff will check whether it is available." : "Please try again before choosing equipment."}{" "}
              <button type="button" onClick={retryOptions} className="min-h-11 font-semibold text-drexel-blue underline">Retry loading availability</button>
            </div>
          )}
          {kind === "lounge" && !options && !optionsError && <p role="status" className="text-sm text-slate-600 sm:col-span-2">Checking lounge availability…</p>}
          {kind === "lounge" && options && options.busy.length > 0 && (
            <div className="text-sm text-slate-700 sm:col-span-2">
              <p className="font-semibold text-drexel-navy">Already booked</p>
              <ul className="mt-1 grid gap-1 sm:grid-cols-2">{options.busy.slice(0, 12).map((b) => <li key={b.starts_at}>{at(b.starts_at)} to {at(b.ends_at)}</li>)}</ul>
            </div>
          )}
          {kind === "equipment" && (
            <fieldset className="sm:col-span-2">
              <legend className="font-semibold text-drexel-navy">What would you like to borrow?</legend>
              {!options ? (!optionsError && <p role="status" className="mt-2 text-slate-600">Loading equipment…</p>) : options.items.length === 0 ? <p className="mt-2 text-slate-600">No equipment is listed yet. Email {email} instead.</p> : (
                <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                  {options.items.map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-3 border border-slate-200 px-3 py-2">
                      <span>{i.name}{i.category ? <span className="text-slate-500"> · {i.category}</span> : null}</span>
                      <input type="number" min={0} max={i.quantity} aria-label={`How many ${i.name}`} value={qty[i.id] ?? 0} onChange={(e) => setQty({ ...qty, [i.id]: Math.max(0, Math.min(i.quantity, Number(e.target.value) || 0)) })} className="w-20 border border-slate-300 px-2 py-1.5" />
                    </li>
                  ))}
                </ul>
              )}
            </fieldset>
          )}
          <Field label={kind === "lounge" ? "What's the event?" : "What's it for?"} wide>
            <textarea name="purpose" required minLength={10} maxLength={2000} rows={4} className={input} />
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
      </fieldset>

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
          disabled={state.status === "sending" || (kind === "equipment" && (!options || options.items.length === 0))}
          className="inline-flex min-h-12 items-center bg-drexel-navy px-7 font-display text-lg font-bold tracking-wide text-white uppercase hover:bg-drexel-blue disabled:opacity-60"
        >
          {state.status === "sending" ? "Sending…" : kind === "feedback" ? "Send feedback" : "Send request"}
        </button>
        <span className="text-sm text-slate-600">Only the GSA board sees what you send.</span>
      </div>
    </form>
  );
}

