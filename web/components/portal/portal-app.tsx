"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError, day, easternToday, thisMonth, type Deadline, type Me, type Rollup } from "./api";
import { Deadlines } from "./deadlines";
import { Audit, People } from "./people";
import { Reports } from "./reports";
import { Requests } from "./requests";
import { Training } from "./training";
import { Chip, Notice, Panel, useLoad } from "./ui";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "requests", label: "Requests" },
  { id: "deadlines", label: "Deadlines" },
  { id: "reports", label: "Reports" },
  { id: "training", label: "Training" },
  { id: "people", label: "People & access" },
  { id: "audit", label: "Audit log", admin: true },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** Cloudflare Access ends the session at this path; it must be a full page load. */
function SignOut() {
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages
    <a className="text-drexel-blue underline" href="/cdn-cgi/access/logout">Sign out</a>
  );
}

export function PortalApp() {
  const [me, setMe] = useState<Me | null>(null);
  const [problem, setProblem] = useState<{ status: number; message: string } | null>(null);
  const [tab, setTab] = useState<Tab>("overview");

  useEffect(() => {
    api<{ member: Me }>("/me")
      .then((r) => setMe(r.member))
      .catch((e: unknown) => setProblem({ status: e instanceof ApiError ? e.status : 0, message: e instanceof Error ? e.message : String(e) }));
    const fromHash = () => {
      const h = window.location.hash.slice(1);
      if (TABS.some((t) => t.id === h)) setTab(h as Tab);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  if (problem) {
    return (
      <div className="mx-auto max-w-xl px-5 py-20">
        <h1 className="text-4xl text-drexel-navy">GSA board portal</h1>
        <div className="mt-6">
          {problem.status === 401 ? (
            <Notice>
              Your sign-in has expired.{" "}
              {/* A full page load, so Cloudflare Access can show its sign-in page. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a className="underline" href="/portal/">Sign in again</a>.
            </Notice>
          ) : problem.status === 403 ? (
            <Notice>{problem.message}</Notice>
          ) : problem.status === 503 ? (
            <Notice>The portal isn&apos;t set up on this site yet. {problem.message}</Notice>
          ) : (
            <Notice>The portal couldn&apos;t load: {problem.message}</Notice>
          )}
        </div>
        <p className="mt-6 text-sm">
          <SignOut /> · <Link className="text-drexel-blue underline" href="/">Back to the GSA website</Link>
        </p>
      </div>
    );
  }
  if (!me) return <p className="mx-auto max-w-7xl px-5 py-20 text-slate-600" role="status">Loading the board portal…</p>;

  const tabs = TABS.filter((t) => !("admin" in t) || me.role === "admin");
  const go = (id: Tab) => {
    setTab(id);
    history.replaceState(null, "", `#${id}`);
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-[0.18em] text-drexel-blue uppercase">GSA board portal</p>
          <h1 className="mt-1 text-4xl text-drexel-navy">Hi, {me.name.split(" ")[0]}</h1>
        </div>
        <p className="text-sm text-slate-600">
          {me.email} · <Chip value={me.role} /> ·{" "}
          <SignOut />
        </p>
      </div>
      <nav aria-label="Portal sections" className="mt-6 flex flex-wrap gap-1 border-b border-slate-200">
        {tabs.map((t) => (
          <a
            key={t.id}
            href={`#${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            onClick={(e) => {
              e.preventDefault();
              go(t.id);
            }}
            className={`min-h-11 border-b-4 px-3 pt-2.5 text-sm font-semibold ${tab === t.id ? "border-drexel-gold text-drexel-navy" : "border-transparent text-slate-600 hover:text-drexel-navy"}`}
          >
            {t.label}
          </a>
        ))}
      </nav>
      <div className="mt-6">
        {tab === "overview" && <Overview me={me} go={go} />}
        {tab === "requests" && <Requests me={me} />}
        {tab === "deadlines" && <Deadlines me={me} />}
        {tab === "reports" && <Reports me={me} />}
        {tab === "training" && <Training me={me} />}
        {tab === "people" && <People me={me} />}
        {tab === "audit" && me.role === "admin" && <Audit />}
      </div>
    </div>
  );
}

function Stat({ label, value, note, onClick, alert }: { label: string; value: string | number; note?: string; onClick: () => void; alert?: boolean }) {
  return (
    <button type="button" onClick={onClick} className="border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-5 text-left shadow-sm hover:shadow-md">
      <span className="block text-xs font-bold tracking-wide text-slate-600 uppercase">{label}</span>
      <span className={`mt-2 block font-display text-4xl font-bold ${alert ? "text-red-800" : "text-drexel-navy"}`}>{value}</span>
      {note && <span className="mt-1 block text-sm text-slate-600">{note}</span>}
    </button>
  );
}

function Overview({ me, go }: { me: Me; go: (t: Tab) => void }) {
  const data = useLoad(async () => {
    const [requests, deadlines, training, rollup] = await Promise.all([
      api<{ counts: Record<string, number> }>("/requests?status=open"),
      api<{ deadlines: Deadline[] }>("/deadlines"),
      api<{ modules: { id: number; required: number }[]; completed: { module_id: number }[] }>("/training"),
      api<Rollup>(`/reports/rollup?period=${thisMonth()}`),
    ]);
    return { requests, deadlines, training, rollup };
  });
  if (data.error) return <Notice>{data.error}</Notice>;
  if (!data.data) return <p className="text-slate-600" role="status">Loading…</p>;
  const { requests, deadlines, training, rollup } = data.data;
  const today = easternToday();
  const open = (requests.counts.new ?? 0) + (requests.counts.triage ?? 0);
  const overdue = deadlines.deadlines.filter((d) => d.due_on < today);
  const required = training.modules.filter((m) => m.required);
  const doneIds = new Set(training.completed.map((c) => c.module_id));
  const myTraining = required.filter((m) => doneIds.has(m.id)).length;
  const reported = me.department ? rollup.submitted.includes(me.department) : null;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Open requests" value={open} note={`${requests.counts.new ?? 0} new`} onClick={() => go("requests")} alert={(requests.counts.new ?? 0) > 0} />
        <Stat label="Overdue deadlines" value={overdue.length} note={`${deadlines.deadlines.length} open in total`} onClick={() => go("deadlines")} alert={overdue.length > 0} />
        <Stat label="My required training" value={`${myTraining}/${required.length}`} onClick={() => go("training")} alert={myTraining < required.length} />
        <Stat
          label="This month's update"
          value={reported === null ? "—" : reported ? "Sent" : "Due"}
          note={`${rollup.submitted.length} of ${rollup.submitted.length + rollup.missing.length} departments`}
          onClick={() => go("reports")}
          alert={reported === false}
        />
      </div>
      <Panel title="Coming up">
        {deadlines.deadlines.length === 0 ? (
          <p className="text-slate-600">No open deadlines.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {deadlines.deadlines.slice(0, 6).map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                <span className="w-36 shrink-0 font-semibold">{day(d.due_on)}</span>
                {d.due_on < today && <Chip value="overdue" />}
                <span className="flex-1">{d.title}</span>
                <Chip value={d.category} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
