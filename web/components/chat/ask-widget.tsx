"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";

type Msg = { role: "user" | "assistant"; content: string; sources?: { title: string; url: string }[]; error?: boolean };

const SUGGESTIONS = ["What’s the next event?", "How do I join the E-Board?", "Where is the Graduate Student Lounge?", "Can GSA help pay for a conference?"];
const PREVIEW_KEY = "gsa-ask-preview";

/** In "preview" mode the button only shows for people who opened the site with ?ask=preview (remembered for the tab). */
function usePreviewUnlocked(mode: string) {
  return useSyncExternalStore(
    () => () => {},
    () => {
      if (mode !== "preview") return true;
      try {
        if (new URLSearchParams(location.search).get("ask") === "preview") sessionStorage.setItem(PREVIEW_KEY, "1");
        return sessionStorage.getItem(PREVIEW_KEY) === "1";
      } catch {
        return false;
      }
    },
    () => false,
  );
}

/** Turns site paths (/events/…) and web addresses in an answer into links. */
function linkify(text: string): ReactNode[] {
  const parts = text.split(/(https?:\/\/[^\s)\]]+|mailto:[^\s)\]]+|[\w.+-]+@drexel\.edu|(?<![\w/])\/(?:events|about|resources|organizations|get-involved|contact)\/[\w\-/#]*|\b\d{3}\.\d{3}\.\d{4}\b|\b(?:988|911)\b)/g);
  return parts.map((p, i) => {
    if (!p) return null;
    if (/^https?:\/\//.test(p)) return <a key={i} href={p.replace(/[.,]$/, "")} className="font-semibold text-drexel-blue underline break-words" target="_blank" rel="noopener noreferrer">{p.replace(/^https?:\/\//, "").replace(/[.,]$/, "")}</a>;
    if (/@drexel\.edu$/.test(p)) return <a key={i} href={`mailto:${p}`} className="font-semibold text-drexel-blue underline">{p}</a>;
    if (/^(\d{3}\.\d{3}\.\d{4}|988|911)$/.test(p)) return <a key={i} href={`tel:${p.replace(/\D/g, "")}`} className="font-semibold text-drexel-blue underline">{p}</a>;
    if (p.startsWith("/")) return <Link key={i} href={p} className="font-semibold text-drexel-blue underline">{p}</Link>;
    return <span key={i}>{p}</span>;
  });
}

export function AskWidget({ mode }: { mode: string }) {
  const unlocked = usePreviewUnlocked(mode);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const panelId = useId();
  const listRef = useRef<HTMLOListElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  // Keep the newest message in view.
  useEffect(() => {
    listRef.current?.lastElementChild?.scrollIntoView({ block: "end", behavior: "auto" });
  }, [msgs, busy]);

  // Escape closes; focus moves into the panel when it opens and back to the button when it closes.
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        launcherRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (!unlocked) return null;

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    const history = msgs.filter((m) => !m.error).map(({ role, content }) => ({ role, content }));
    setMsgs((m) => [...m, { role: "user", content: q }]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: q, history }) });
      const data = (await res.json().catch(() => ({}))) as { answer?: string; sources?: Msg["sources"]; error?: string };
      setMsgs((m) => [...m, data.answer ? { role: "assistant", content: data.answer, sources: data.sources } : { role: "assistant", content: data.error ?? "Something went wrong. Please try again.", error: true }]);
    } catch {
      setMsgs((m) => [...m, { role: "assistant", content: "I couldn't reach the server. Check your connection and try again.", error: true }]);
    } finally {
      setBusy(false);
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(input);
  };

  return (
    <>
      <button
        ref={launcherRef}
        type="button"
        data-ask-launcher
        data-track={open ? undefined : "Open Ask GSA"}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className={`ask-launcher fixed right-4 bottom-4 z-40 inline-flex h-14 items-center gap-2 rounded-full border-2 border-drexel-navy bg-drexel-gold px-4 font-display text-lg font-bold tracking-wide text-drexel-navy uppercase shadow-xl hover:bg-white motion-safe:transition motion-safe:duration-200 motion-safe:hover:-translate-y-0.5 sm:px-5 ${open ? "max-sm:hidden" : ""}`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12zM8.5 11h.01M12 11h.01M15.5 11h.01" />}
        </svg>
        <span className="max-sm:sr-only">{open ? "Close" : "Ask GSA"}</span>
      </button>

      <section
        id={panelId}
        role="dialog"
        aria-modal="false"
        aria-label="Ask GSA chat"
        hidden={!open}
        className="fixed inset-0 z-50 flex flex-col bg-white shadow-2xl sm:inset-auto sm:right-4 sm:bottom-22 sm:h-[min(40rem,calc(100dvh-8rem))] sm:w-[25rem] sm:border sm:border-slate-200 motion-safe:animate-fade-up"
      >
        <header className="flex items-center gap-3 border-t-4 border-drexel-gold bg-drexel-navy px-5 py-4 text-white">
          <div className="min-w-0 flex-1">
            <p className="font-display text-2xl leading-none font-bold tracking-wide uppercase">
              Ask GSA <span className="ml-1 align-middle bg-drexel-gold px-1.5 py-0.5 font-sans text-[0.65rem] tracking-[0.14em] text-drexel-navy">Beta</span>
            </p>
            <p className="mt-1 text-sm text-slate-300">Answers from this website. Always check the linked page.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              launcherRef.current?.focus();
            }}
            className="inline-flex size-11 items-center justify-center border border-white/30 hover:border-drexel-gold hover:text-drexel-gold"
            aria-label="Close chat"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </header>

        <ol ref={listRef} aria-live="polite" className="flex-1 space-y-3 overflow-y-auto bg-canvas px-4 py-4">
          <li className="max-w-[90%] border border-slate-200 bg-white p-3 text-[0.95rem] leading-relaxed text-slate-800">
            Hi! I can answer questions about GSA events, resources, organizations and the board, using what’s on this site.
            <div className="mt-3 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => void ask(s)} disabled={busy} className="min-h-9 border border-drexel-blue/40 bg-sky-50 px-3 text-left text-sm font-semibold text-drexel-blue hover:border-drexel-blue disabled:opacity-50">
                  {s}
                </button>
              ))}
            </div>
          </li>
          {msgs.map((m, i) =>
            m.role === "user" ? (
              <li key={i} className="ml-auto max-w-[85%] bg-drexel-navy p-3 text-[0.95rem] leading-relaxed whitespace-pre-line text-white">
                <span className="sr-only">You: </span>
                {m.content}
              </li>
            ) : (
              <li key={i} className={`max-w-[90%] border p-3 text-[0.95rem] leading-relaxed whitespace-pre-line ${m.error ? "border-amber-400 bg-amber-50 text-amber-950" : "border-slate-200 bg-white text-slate-800"}`}>
                <span className="sr-only">Ask GSA: </span>
                {linkify(m.content)}
                {!!m.sources?.length && (
                  <div className="mt-3 border-t border-slate-200 pt-2">
                    <p className="text-xs font-bold tracking-[0.14em] text-slate-500 uppercase">From these pages</p>
                    <ul className="mt-1 space-y-1">
                      {m.sources.map((s) => (
                        <li key={s.url}>
                          <Link href={s.url} onClick={() => setOpen(false)} className="text-sm font-semibold text-drexel-blue underline hover:text-drexel-navy">
                            {s.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            ),
          )}
          {busy && (
            <li className="inline-flex items-center gap-1.5 border border-slate-200 bg-white px-4 py-3" aria-label="Ask GSA is typing">
              {[0, 1, 2].map((d) => (
                <span key={d} className="size-2 rounded-full bg-drexel-blue motion-safe:animate-bounce" style={{ animationDelay: `${d * 150}ms` }} />
              ))}
            </li>
          )}
        </ol>

        <form onSubmit={submit} className="border-t border-slate-200 bg-white p-3">
          <label htmlFor={`${panelId}-q`} className="sr-only">Your question</label>
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              id={`${panelId}-q`}
              rows={1}
              maxLength={400}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void ask(input);
                }
              }}
              placeholder="Ask about events, resources…"
              className="max-h-32 min-h-11 flex-1 resize-none border border-slate-300 px-3 py-2.5 text-base focus:border-drexel-blue"
            />
            <button type="submit" disabled={busy || !input.trim()} className="inline-flex size-11 shrink-0 items-center justify-center bg-drexel-gold text-drexel-navy hover:bg-drexel-navy hover:text-white disabled:opacity-40 disabled:hover:bg-drexel-gold disabled:hover:text-drexel-navy" aria-label="Send">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500">AI answers can be wrong. Don’t share private information. This site doesn’t save your questions.</p>
        </form>
      </section>
    </>
  );
}

