"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, photoUrl, type Me } from "./api";
import { Command } from "./command";
import { Calendar } from "./calendar";
import { CalendarControl } from "./calendar-control";
import { Departments } from "./departments";
import { Home } from "./home";
import { Invite } from "./invite";
import { Library } from "./library";
import type { Section } from "./home-data";
import { Icon, type IconName } from "./icons";
import { Avatar } from "./look";
import { Audit } from "./access";
import { Advisors, SendToAdvisor } from "./advisors";
import { Checklists } from "./checklists";
import { Office } from "./office";
import { People } from "./people";
import { Reports } from "./reports";
import { Requests } from "./requests";
import { Resources } from "./resources";
import { SignIn, SignOut } from "./sign-in";
import { Training } from "./training";
import { Votes } from "./votes";
import { Applications } from "./applications";
import { Finance } from "./finance";
import { Tools } from "./tools";
import { Notice, Panel } from "./ui";

const MENU: { id: Section & IconName; label: string; admin?: true }[] = [
  { id: "home", label: "Home" },
  { id: "calendar", label: "Calendar" },
  { id: "resources", label: "Resources" },
  { id: "library", label: "Documents" },
  { id: "votes", label: "Votes" },
  { id: "finance", label: "Finance" },
  { id: "departments", label: "Departments" },
  { id: "team", label: "Team" },
  { id: "training", label: "Training" },
  { id: "manage", label: "Manage", admin: true },
];
/** Requests and reports are left out of the menu for now but still work. Old addresses keep working too. */
const SECTIONS = new Set<string>([...MENU.map((m) => m.id), "office", "checklists", "advisors", "send", "invite", "requests", "reports", "calendar-control", "applications", "tools"]);
const OLD: Record<string, Section> = { overview: "home", deadlines: "calendar", people: "team", audit: "manage" };
const PREVIEW_DEPARTMENT = "Student Life";

export function PortalApp() {
  const [me, setMe] = useState<Me | null>(null);
  const [via, setVia] = useState("dev");
  const [problem, setProblem] = useState<{ status: number; message: string } | null>(null);
  const [tab, setTab] = useState<Section>("home");
  const [preview, setPreview] = useState(false);
  const [searching, setSearching] = useState(false);
  const more = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    api<{ member: Me; signedInVia: string }>("/me")
      .then((r) => {
        setMe(r.member);
        setVia(r.signedInVia);
      })
      .catch((e: unknown) => setProblem({ status: e instanceof ApiError ? e.status : 0, message: e instanceof Error ? e.message : String(e) }));
    const fromHash = () => {
      const raw = window.location.hash.slice(1).split("/")[0]; // "#library/constitution/3.1" opens Documents
      const h = OLD[raw] ?? (raw || "home");
      if (SECTIONS.has(h)) setTab(h as Section);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("hashchange", fromHash);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  if (problem) {
    return (
      <div data-portal className="mx-auto max-w-xl px-5 py-20">
        <Image src="/gsa-seal.png" alt="" width={72} height={72} unoptimized priority />
        <h1 className="mt-6 text-[2.75rem] font-semibold text-drexel-navy">GSA board portal</h1>
        <div className="mt-6">
          {problem.status === 401 ? (
            <SignIn />
          ) : problem.status === 403 ? (
            <Notice>{problem.message}</Notice>
          ) : problem.status === 503 ? (
            <Notice>The portal isn&apos;t set up on this site yet. {problem.message}</Notice>
          ) : (
            <Notice>The portal couldn&apos;t load: {problem.message}</Notice>
          )}
        </div>
        <p className="mt-6 text-sm">
          {problem.status === 403 && <><SignOut via="access" /> · </>}
          <Link className="text-drexel-blue underline" href="/">Back to the GSA website</Link>
        </p>
      </div>
    );
  }
  if (!me) return <div data-portal className="grid min-h-dvh place-items-center bg-drexel-navy text-lg text-slate-200"><p role="status">Opening the board portal…</p></div>;

  // What an admin sees when checking a chair's view. Display only: the server still decides what each person may do.
  const view: Me = preview ? { ...me, role: "officer", department: PREVIEW_DEPARTMENT, title: "Chair" } : me;
  const admin = view.role === "admin";
  const menu = MENU.filter((m) => (!m.admin || admin) && (m.id !== "finance" || admin || (view.tools?.finance ?? "none") !== "none"));
  const current = ["manage", "office", "checklists", "advisors", "send", "invite", "calendar-control", "applications", "tools"].includes(tab) && !admin ? "home" : tab;
  const go = (id: Section) => {
    setTab(id);
    if (id !== tab || window.location.hash !== `#${id}`) {
      history.pushState(null, "", `#${id}`); // a new history entry, so Back returns to the section before
      window.dispatchEvent(new Event("portal:hash"));
    }
    window.scrollTo({ top: 0 });
  };

  const addDate = () => {
    go("calendar");
    setTimeout(() => window.dispatchEvent(new Event("portal:add-date")), 60);
  };
  const title = MENU.find((m) => m.id === current)?.label ?? ({ office: "Office access", checklists: "Joining and leaving", advisors: "Advisors", send: "Send to an advisor", invite: "Invite to the team", requests: "Requests", "calendar-control": "Calendar control", applications: "Applications", tools: "Tools" }[current as string] ?? "Monthly reports");
  const items = (list: typeof menu, cls: (on: boolean) => string) =>
    list.map((m) => (
      <a
        key={m.id}
        href={`#${m.id}`}
        aria-current={current === m.id ? "page" : undefined}
        onClick={(e) => {
          e.preventDefault();
          go(m.id);
        }}
        className={cls(current === m.id)}
      >
        <Icon name={m.id} className="size-[1.4rem]" />
        {m.label}
      </a>
    ));
  const account = (
    <>
      <div className="flex items-center gap-3">
        <Avatar name={view.name} department={view.department} photo={photoUrl(view)} size={42} />
        <p className="min-w-0 leading-snug"><span className="block truncate font-semibold">{view.name}</span><span className="block truncate text-[0.95rem] text-slate-300">{view.title ?? view.department ?? "Board member"}</span></p>
      </div>
      <div className="mt-2 flex flex-col items-start text-[0.95rem] text-slate-200 [&_*]:hover:text-white [&>*]:min-h-11 [&>*]:items-center [&>*]:gap-2.5 [&>*]:inline-flex">
        {me.role === "admin" && (
          <button type="button" onClick={() => { more.current?.close(); setPreview(!preview); }}><Icon name="eye" />{preview ? "Back to my view" : "See it as a chair"}</button>
        )}
        <Link href="/"><Icon name="out" />Public site</Link>
        {via !== "dev" && <span className="[&_*]:text-slate-200"><SignOut via={via} /></span>}
      </div>
    </>
  );
  const thumb = (on: boolean) => `flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[0.8rem] font-semibold ${on ? "text-white" : "text-slate-300"}`;

  return (
    <div data-portal className="min-h-dvh lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <Reconnecting />
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-drexel-navy-dark p-4 text-white lg:flex">
        <p className="flex items-center gap-3 px-2 py-2 text-lg leading-tight font-semibold">
          <Image src="/gsa-seal.png" alt="" width={44} height={44} unoptimized priority />
          GSA board portal
        </p>
        <nav aria-label="Portal sections" className="mt-6 space-y-1">
          {items(menu, (on) => `flex min-h-12 items-center gap-3.5 rounded-2xl px-3.5 text-[1.05rem] transition-colors ${on ? "bg-white font-semibold text-drexel-navy" : "text-slate-100 hover:bg-white/10"}`)}
        </nav>
        <div className="mt-auto px-2 pt-6">{account}</div>
      </aside>

      <div className="min-w-0 pb-20 lg:pb-0">
        {preview && (
          <p className="flex flex-wrap items-center justify-center gap-x-3 bg-drexel-gold px-5 py-1 text-center font-semibold text-drexel-navy">
            You&apos;re seeing what a {PREVIEW_DEPARTMENT} chair sees.
            <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => setPreview(false)}>Back to my view</button>
          </p>
        )}
        <header className={`px-5 pt-4 sm:px-8 lg:px-10 lg:pt-6 ${current === "home" ? "bg-drexel-navy text-white" : "text-drexel-navy"}`}>
          <button type="button" onClick={() => setSearching(true)} className={`flex min-h-12 w-full max-w-xl items-center gap-3 rounded-full px-5 text-left transition-colors ${current === "home" ? "bg-white/12 text-slate-100 hover:bg-white/20" : "bg-[#e9eff6] text-slate-700 hover:bg-[#dbe5f0]"}`}>
            <Icon name="search" />
            <span className="flex-1 truncate">Search guides, people, dates</span>
            <kbd className="hidden font-sans text-sm sm:block">Ctrl K</kbd>
          </button>
        </header>
        {current === "home" ? (
          <Home key={view.role} me={view} go={go} addDate={addDate} />
        ) : (
          <div className="px-5 py-8 sm:px-8 lg:px-10">
            <h1 className="mb-7 text-[clamp(2.25rem,1.6rem+2vw,3.25rem)] font-semibold tracking-[-0.03em]! text-drexel-navy">{title}</h1>
            {current === "calendar" && <Calendar key={view.role + (view.department ?? "")} me={view} />}
            {current === "resources" && <Resources go={go} />}
            {current === "library" && <Library me={view} />}
            {current === "votes" && <Votes me={view} />}
            {current === "finance" && <Finance key={view.role + (view.department ?? "")} me={view} />}
            {current === "departments" && <Departments me={view} />}
            {current === "team" && <People me={view} onMyPhoto={(photo) => setMe({ ...me, photo })} />}
            {current === "training" && <Training me={view} />}
            {current === "requests" && <Requests me={view} />}
            {current === "reports" && <Reports me={view} />}
            {current === "manage" && <Manage go={go} />}
            {current === "office" && admin && <Office />}
            {current === "checklists" && admin && <Checklists me={view} />}
            {current === "advisors" && admin && <Advisors />}
            {current === "send" && admin && <SendToAdvisor me={view} />}
            {current === "invite" && admin && <Invite me={view} />}
            {current === "calendar-control" && admin && <CalendarControl />}
            {current === "applications" && admin && <Applications me={view} />}
            {current === "tools" && admin && <Tools />}
          </div>
        )}
      </div>

      {/* Phones and small tablets: the four most used pages within thumb reach, the rest behind More. */}
      <nav aria-label="Portal sections" className="fixed inset-x-0 bottom-0 z-40 flex bg-drexel-navy-dark px-2 pb-[env(safe-area-inset-bottom)] lg:hidden">
        {items(menu.slice(0, 3), thumb)}
        {items(menu.filter((m) => m.id === "team"), thumb)}
        <button type="button" className={thumb(false)} onClick={() => more.current?.showModal()}><Icon name="more" className="size-[1.4rem]" />More</button>
      </nav>
      <dialog ref={more} aria-label="More" onClick={(e) => (e.target === e.currentTarget || (e.target as Element).closest("a")) && e.currentTarget.close()} className="mb-0! w-full max-w-none! rounded-t-3xl bg-drexel-navy-dark text-white lg:hidden">
        <div className="p-5">
          <div className="flex justify-end"><button type="button" aria-label="Close" className="grid size-11 place-items-center rounded-full hover:bg-white/10" onClick={() => more.current?.close()}><Icon name="close" /></button></div>
          {items(menu.filter((m) => ["library", "votes", "finance", "departments", "training", "manage"].includes(m.id)), (on) => `flex min-h-13 items-center gap-4 rounded-2xl px-3 text-lg ${on ? "bg-white font-semibold text-drexel-navy" : ""}`)}
          <div className="mt-4 border-t border-white/15 px-2 pt-5">{account}</div>
        </div>
      </dialog>
      {searching && <Command pages={menu} go={go} onClose={() => setSearching(false)} />}
    </div>
  );
}

function Manage({ go }: { go: (s: Section) => void }) {
  const items: { id: Section; title: string; text: string }[] = [
    { id: "team", title: "Members and access", text: "Add people, set permissions, and end access when someone leaves." },
    { id: "applications", title: "Applications", text: "People who applied to join the board: interviews, scores, and putting an appointment to a vote." },
    { id: "invite", title: "Invite to the team", text: "A welcome email with the portal link, ready to copy and send from the GSA account. Shows who hasn't been invited or signed in yet." },
    { id: "checklists", title: "Joining and leaving", text: "Checklists for new and departing members: access, handover, training and the website." },
    { id: "send", title: "Send to an advisor", text: "An Excel roster with the people who need something at the top, and an email to the advisor who can arrange it." },
    { id: "advisors", title: "Advisors", text: "Who advises the GSA, how to reach them, and what each one can arrange." },
    { id: "tools", title: "Tools", text: "Who can use Finance (and later other tools): a level per department, and for any one person." },
    { id: "calendar-control", title: "Calendar control", text: "How much of the calendar each department, or one person, can change." },
    { id: "office", title: "Office access", text: "Cards, keys and codes for GSA spaces: requests, who holds what, and what to take back." },
    { id: "requests", title: "Requests", text: "Co-sponsorship requests and feedback from the public form." },
    { id: "reports", title: "Monthly reports", text: "Set aside for now. Kept here so nothing is lost." },
  ];
  return (
    <div className="space-y-8">
      <Panel title="People and records">
        <ul className="grid gap-6 sm:grid-cols-3">
          {items.map((i) => (
            <li key={i.id}>
              <button type="button" className="inline-flex min-h-11 items-center gap-2 text-left text-lg font-semibold text-drexel-blue hover:underline" onClick={() => go(i.id)}>{i.title}<Icon name="arrow" className="size-4" /></button>
              <p className="mt-1 text-sm text-slate-700">{i.text}</p>
            </li>
          ))}
        </ul>
      </Panel>
      <Audit />
    </div>
  );
}

/** A quiet note while the portal is briefly out of reach; requests carry on by themselves when it's back. */
function Reconnecting() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const seen = (e: Event) => setOn((e as CustomEvent<{ reconnecting: boolean }>).detail.reconnecting);
    window.addEventListener("portal:connection", seen);
    return () => window.removeEventListener("portal:connection", seen);
  }, []);
  return (
    <p role="status" aria-live="polite" className={`pointer-events-none fixed top-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-drexel-navy-dark px-5 py-2.5 font-semibold text-white shadow-lg transition-opacity ${on ? "opacity-100" : "opacity-0"}`}>
      {on ? "Reconnecting to the portal…" : ""}
    </p>
  );
}
