"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { APPLY_DEPARTMENTS, HOURS, QUESTIONS, RESUME_MAX, ROLE_INTERESTS } from "../portal/apply-rules";
import { SITE_KEY, Turnstile } from "./request-form";

/** The application to join the GSA board. Posts to /api/apply (functions/api/apply.ts). */
type State = { status: "idle" | "sending" | "sent" | "error"; message?: string; updated?: boolean };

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

export function ApplyForm({ email }: { email: string }) {
  const [state, setState] = useState<State>({ status: "idle" });
  const [token, setToken] = useState("");
  const [challenge, setChallenge] = useState(0);
  const [role, setRole] = useState("");
  const needsCheck = Boolean(SITE_KEY);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (needsCheck && !token) return setState({ status: "error", message: "Please complete the human check first." });
    const form = e.currentTarget;
    const data = new FormData(form);
    const resume = data.get("resume");
    if (resume instanceof File && resume.size > RESUME_MAX) return setState({ status: "error", message: "The resume must be a PDF under 5 MB." });
    if (resume instanceof File && !resume.size) data.delete("resume");
    data.set("turnstile_token", token);
    setState({ status: "sending" });
    try {
      const res = await fetch("/api/apply", { method: "POST", body: data });
      const out = (await res.json().catch(() => ({}))) as { error?: string; updated?: boolean };
      if (!res.ok) throw new Error(out.error ?? `The application couldn't be sent (error ${res.status}).`);
      form.reset();
      setState({ status: "sent", updated: out.updated });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setToken("");
      setChallenge((n) => n + 1);
      setState({ status: "error", message: err instanceof Error ? err.message : "The application couldn't be sent." });
    }
  };

  if (state.status === "sent") {
    return (
      <div role="status" className="self-start border-l-4 border-drexel-gold bg-white p-6 shadow-sm">
        <p className="text-2xl font-semibold text-drexel-navy">{state.updated ? "Your application is updated." : "Thank you. Your application is in."}</p>
        <p className="mt-3 text-slate-700">The board reviews applications twice a month and will email you about a short conversation. Nothing else to do for now.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="relative space-y-8 border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-4 font-display text-xl font-bold tracking-wide text-drexel-navy uppercase">About you</legend>
        <Field label="Your name"><input name="name" required minLength={2} maxLength={100} className={input} autoComplete="name" /></Field>
        <Field label="Drexel email"><input name="email" type="email" required maxLength={254} pattern="[^@\s]+@[Dd][Rr][Ee][Xx][Ee][Ll]\.[Ee][Dd][Uu]" title="Your @drexel.edu address" className={input} autoComplete="email" /></Field>
        <Field label="Program and year" hint="optional" wide><input name="program" maxLength={120} className={input} placeholder="PhD Biomedical Engineering, 2nd year" /></Field>
      </fieldset>

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-4 font-display text-xl font-bold tracking-wide text-drexel-navy uppercase">Where you&apos;d help</legend>
        <Field label="Department that interests you most">
          <select name="department" required defaultValue="" className={input}>
            <option value="" disabled>Choose one</option>
            {APPLY_DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
          </select>
        </Field>
        <Field label="Second choice" hint="optional">
          <select name="second_choice" defaultValue="" className={input}>
            <option value="">None</option>
            {APPLY_DEPARTMENTS.filter((d) => d !== "Not sure yet").map((d) => <option key={d}>{d}</option>)}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <p className="font-semibold text-drexel-navy" id="role-label">What are you looking for?</p>
          <div className="mt-2 space-y-1" role="radiogroup" aria-labelledby="role-label">
            {ROLE_INTERESTS.map((r) => (
              <label key={r.key} className="flex min-h-11 items-center gap-3">
                <input type="radio" name="role_interest" value={r.key} required className="size-5" onChange={() => setRole(r.key)} />{r.label}
              </label>
            ))}
          </div>
        </div>
        <Field label="Time you can realistically give">
          <select name="hours" required defaultValue="" className={input}>
            <option value="" disabled>Choose one</option>
            {HOURS.map((h) => <option key={h}>{h}</option>)}
          </select>
        </Field>
      </fieldset>

      <fieldset className="grid gap-5">
        <legend className="mb-4 font-display text-xl font-bold tracking-wide text-drexel-navy uppercase">A few questions</legend>
        {QUESTIONS.map((q) => (
          <Field key={q.key} label={q.label} hint={q.key === "schedule" ? "optional" : undefined}>
            <textarea name={q.key} required={q.key !== "schedule"} minLength={q.key === "schedule" ? undefined : 10} maxLength={q.max} rows={q.key === "schedule" ? 2 : 4} className={input} />
          </Field>
        ))}
        {role === "leadership" && (
          <label className="flex items-start gap-3 bg-[#f2f5f9] p-4">
            <input type="checkbox" name="eligible_confirmed" value="true" className="mt-1 size-5 shrink-0" />
            <span>For Executive Board seats (Vice Presidents and the President): I take in-person classes and hold at least a 3.0 GPA. <span className="text-slate-600">Leave it unticked if you&apos;re applying to be a chair or committee member.</span></span>
          </label>
        )}
        <Field label="Resume" hint="optional, PDF up to 5 MB">
          <input type="file" name="resume" accept="application/pdf,.pdf" className={`${input} py-2`} />
        </Field>
      </fieldset>

      {/* Bots fill this in; people never see it. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      {needsCheck && <Turnstile key={challenge} onToken={setToken} />}
      {state.status === "error" && <p role="alert" className="border-l-4 border-red-700 bg-red-50 px-4 py-3 text-red-900">{state.message}</p>}
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={state.status === "sending"} className="inline-flex min-h-12 items-center bg-drexel-navy px-7 font-display text-lg font-bold tracking-wide text-white uppercase hover:bg-drexel-blue disabled:opacity-60">
          {state.status === "sending" ? "Sending…" : "Send my application"}
        </button>
        <span className="text-sm text-slate-600">Only the GSA board sees it. Questions: {email}</span>
      </div>
    </form>
  );
}
