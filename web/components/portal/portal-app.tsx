"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, photoUrl, type Me } from "./api";
import { Calendar } from "./calendar";
import { Checklists } from "./checklist";
import { Command } from "./command";
import { Departments } from "./departments";
import { Home } from "./home";
import type { Section } from "./home-data";
import { Icon, type IconName } from "./icons";
import { Bell, useNotifications, WaitingCard } from "./notifications";
import { Avatar } from "./look";
import { Audit } from "./access";
import { People } from "./people";
import { Reports } from "./reports";
import { Requests } from "./requests";
import { Resources } from "./resources";
import { SignIn, SignOut } from "./sign-in";
import { Training } from "./training";
import { Website } from "./website";
import { Emails } from "./emails";
import { Plans } from "./plans";
import { Finance } from "./finance";
import { Inventory } from "./inventory";
import { Notice, Panel } from "./ui";

import { AccessControl } from "./access-control";
import { ConsolidatedSection, type ModuleTab } from "./consolidated-section";
import { Finance as FiscalFinance } from "../portal-advanced/finance";
import { Calendar as PlanningCalendar } from "../portal-advanced/calendar";
import { CalendarControl } from "../portal-advanced/calendar-control";
import { Checklists as TransitionChecklists } from "../portal-advanced/checklists";
import { Departments as DepartmentHandbook } from "../portal-advanced/departments";
import { Training as Lessons } from "../portal-advanced/training";
import { Library } from "../portal-advanced/library";
import { Votes } from "../portal-advanced/votes";
import { Advisors, SendToAdvisor } from "../portal-advanced/advisors";
import { Office } from "../portal-advanced/office";
import { Tools } from "../portal-advanced/tools";
import { Invite } from "../portal-advanced/invite";
import { Awards } from "../portal-advanced/awards";
import { OperationsSummary } from "./operations-summary";

const MENU: { id: Section & IconName; label: string; admin?: true }[] = [
  { id: "home", label: "Home" },
  { id: "calendar", label: "Calendar" },
  { id: "plans", label: "Event plans" },
  { id: "finance", label: "Finance" },
  { id: "inventory", label: "Inventory" },
  { id: "resources", label: "Resources" },
  { id: "departments", label: "Departments" },
  { id: "team", label: "Team" },
  { id: "training", label: "Training" },
  { id: "website", label: "Website" },
  { id: "emails", label: "Emails" },
  { id: "library", label: "Documents", admin: true },
  { id: "votes", label: "Votes", admin: true },
  { id: "manage", label: "Manage", admin: true },
  { id: "access-control", label: "Access control", admin: true },
];
/** Requests and reports are left out of the menu for now but still work. Old addresses keep working too. */
const SECTIONS = new Set<string>([...MENU.map((m) => m.id), "requests", "reports"]);
const OLD: Record<string, Section> = { overview: "home", deadlines: "calendar", people: "team", audit: "manage", advanced: "manage", office: "manage", checklists: "manage", advisors: "manage", send: "manage", invite: "team", "calendar-control": "calendar", tools: "access-control" };
const LEGACY_SUB: Record<string,string> = {advanced:"", office:"office",checklists:"transition",advisors:"advisors",send:"send",invite:"invites","calendar-control":"access",tools:"tools"};
const PREVIEW_DEPARTMENT = "Student Life";
type PortalAccess = {
  pages: string[];
  superAdmin: boolean;
  flags: Record<string, boolean>;
  policyEnabled?: boolean;
  position?: string;
  grants?: Record<string, { actions: string[]; scope: string }>;
};

export function PortalApp() {
  const [me, setMe] = useState<Me | null>(null);
  const [access, setAccess] = useState<PortalAccess | null>(null);
  const [via, setVia] = useState("dev");
  const [problem, setProblem] = useState<{ status: number; message: string } | null>(null);
  const [tab, setTab] = useState<Section>("home");
  const [sub, setSub] = useState("");
  const [preview, setPreview] = useState(false);
  const [searching, setSearching] = useState(false);
  const more = useRef<HTMLDialogElement>(null);
  // Reload mounted views (including search and notifications) if authority changes,
  // even if the list of visible pages stays the same.
  const accessKey = JSON.stringify([me?.id, me?.role, me?.department, access?.pages, access?.flags, access?.policyEnabled, access?.position, access?.grants]);
  const notes = useNotifications(accessKey);

  const refreshAccess = () => api<{ member: Me; signedInVia: string; access: NonNullable<typeof access> }>("/me")
      .then(r => {setMe({...r.member,superAdmin:r.access.superAdmin});setAccess(r.access);setVia(r.signedInVia);});
  useEffect(() => {
    api<{ member: Me; signedInVia: string; access: NonNullable<typeof access> }>("/me")
      .then((r) => {
        setMe({...r.member,superAdmin:r.access.superAdmin});
        setAccess(r.access);
        setVia(r.signedInVia);
      })
      .catch((e: unknown) => setProblem({ status: e instanceof ApiError ? e.status : 0, message: e instanceof Error ? e.message : String(e) }));
    const poll = () => {if(document.visibilityState==="visible") void api<{member:Me;signedInVia:string;access:NonNullable<typeof access>}>("/me").then(r=>{setMe({...r.member,superAdmin:r.access.superAdmin});setAccess(r.access);}).catch(e=>{if(e instanceof ApiError && [401,403].includes(e.status))setProblem({status:e.status,message:e.message});});};
    const timer = setInterval(poll,30_000);
    document.addEventListener("visibilitychange",poll);
    const fromHash = () => {
      const [raw, ...rest] = window.location.hash.slice(1).split("/");
      const h = OLD[raw] ?? (raw || "home");
      if (SECTIONS.has(h)) { setTab(h as Section); setSub(raw === "departments" && rest[1] === "funding" ? "awards" : LEGACY_SUB[raw] ?? rest[0] ?? ""); }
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
      clearInterval(timer);
      document.removeEventListener("visibilitychange",poll);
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
  if (!me || !access) return <div data-portal className="grid min-h-dvh place-items-center bg-drexel-navy text-lg text-slate-200"><p role="status">Opening the board portal…</p></div>;

  // What an admin sees when checking a chair's view. Display only: the server still decides what each person may do.
  const view: Me = preview && !access.policyEnabled ? { ...me, role: "officer", department: PREVIEW_DEPARTMENT, title: "Chair" } : me;
  const admin = view.role === "admin";
  const has = (page:string) => access.pages.includes(page);
  const pilot = (page:string) => admin && has("advanced") && has("advanced-"+page) && !!access.flags.ADVANCED_PORTAL_ENABLED;
  // Navigation groups do not confer API permissions; each pane has its own original permission.
  const can = (id: Section) => id === "home" ||
    (has(id) && (!["manage","access-control"].includes(id) || admin) && id !== "advanced") ||
    (id==="calendar"&&(pilot("calendar")||pilot("calendar-control"))) ||
    (id==="finance"&&pilot("finance")) ||
    (id==="departments"&&(pilot("departments")||(pilot("awards")&&!!access.flags.ADVANCED_AWARDS_ENABLED))) ||
    (id==="training"&&pilot("training")) ||
    (id==="team"&&pilot("invites")) ||
    (id==="library"&&pilot("library")) ||
    (id==="votes"&&pilot("motions")) ||
    (id==="manage"&&["checklists","advisors","office"].some(pilot)) ||
    (id==="access-control"&&pilot("tools"));
  const menu = MENU.filter((m) => can(m.id));
  const resourcesAllowed = [...access.pages, ...menu.filter(m=>m.id==="library"||m.id==="votes").map(m=>m.id)];
  const canAction = (page: Section, action: string) => has(page) && (!access.policyEnabled || !!access.grants?.[page]?.actions.includes(action));
  const visibleNotes = notes.data?.notifications.filter(n=>!n.section||can(n.section as Section)) ?? [];
  const noteData=notes.data?{...notes.data,notifications:visibleNotes,unread:visibleNotes.filter(n=>!n.read_at).length,waiting:can("website")?notes.data.waiting:[]}:null;
  const current = can(tab) ? tab : "home";
  const go = (id: Section) => {
    if (!can(id)) return;
    setTab(id); setSub("");
    if (window.location.hash !== `#${id}`) history.pushState(null, "", `#${id}`);
    window.dispatchEvent(new Event("portal:hash")); // a new history entry, so Back returns to the section before
    window.scrollTo({ top: 0 });
  };

  const addDate = () => {
    if (!canAction("calendar", "create")) return;
    go("calendar");
    setTimeout(() => document.getElementById("new-date-title")?.focus(), 60);
  };
  const showTabs = (items: ModuleTab[]) => <ConsolidatedSection section={current} initial={sub} tabs={items.filter(t=>t.visible)} onSelect={(key)=>{setSub(key); const hash = key ? `#${current}/${key}` : `#${current}`; if(window.location.hash!==hash)history.pushState(null,"",hash);window.dispatchEvent(new Event("portal:hash"));}}/>;
  const title = MENU.find((m) => m.id === current)?.label ?? (current === "requests" ? "Requests" : "Monthly reports");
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
        {me.role === "admin" && !access.policyEnabled && (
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
        {preview && !access.policyEnabled && (
          <p className="flex flex-wrap items-center justify-center gap-x-3 bg-drexel-gold px-5 py-1 text-center font-semibold text-drexel-navy">
            You&apos;re seeing what a {PREVIEW_DEPARTMENT} chair sees.
            <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => setPreview(false)}>Back to my view</button>
          </p>
        )}
        <header className={`flex items-center gap-3 px-5 pt-4 sm:px-8 lg:px-10 lg:pt-6 ${current === "home" ? "bg-drexel-navy text-white" : "text-drexel-navy"}`}>
          <button type="button" onClick={() => setSearching(true)} className={`flex min-h-12 w-full max-w-xl items-center gap-3 rounded-full px-5 text-left transition-colors ${current === "home" ? "bg-white/12 text-slate-100 hover:bg-white/20" : "bg-[#e9eff6] text-slate-700 hover:bg-[#dbe5f0]"}`}>
            <Icon name="search" />
            <span className="flex-1 truncate">Search guides, people, dates</span>
            <kbd className="hidden font-sans text-sm sm:block">Ctrl K</kbd>
          </button>
          <div className="ml-auto"><Bell data={noteData} reload={notes.reload} go={go} dark={current === "home"} /></div>
        </header>
        {current === "home" ? (
          <>
            {(!preview || access.policyEnabled) && <WaitingCard waiting={noteData?.waiting ?? []} go={go} />}
            <Home key={view.role+accessKey} me={view} go={go} addDate={addDate} allowed={resourcesAllowed} canCreateDate={canAction("calendar", "create")} canEditDate={canAction("calendar", "edit")} />
            {admin&&<OperationsSummary key={accessKey} modules={["checklists","office","motions","finance","calendar","training","awards"].filter(p=>pilot(p)&&(p!=="awards"||!!access.flags.ADVANCED_AWARDS_ENABLED))}/>}
          </>
        ) : (
          <div key={current + (current === "access-control" ? "" : accessKey)} className="px-5 py-8 sm:px-8 lg:px-10">
            <h1 className="mb-7 text-[clamp(2.25rem,1.6rem+2vw,3.25rem)] font-semibold tracking-[-0.03em]! text-drexel-navy">{title}</h1>
            {current === "calendar" && showTabs([
              {key:"",label:"Dates & event tasks",visible:has("calendar"),content:<Calendar me={view}/>},
              {key:"planning",label:"Planning calendar",visible:pilot("calendar"),content:<PlanningCalendar me={view}/>},
              {key:"access",label:"Calendar permissions",visible:pilot("calendar-control"),content:<CalendarControl/>},
            ])}
            {current === "resources" && <Resources go={go} allowed={resourcesAllowed} />}
            {current === "departments" && (pilot("departments") ? <DepartmentHandbook me={view} awardsEnabled={pilot("awards")&&!!access.flags.ADVANCED_AWARDS_ENABLED}/> : showTabs([
              {key:"",label:"Department directory",visible:has("departments"),content:<Departments/>},
              {key:"awards",label:"Academic Affairs awards",visible:pilot("awards")&&!!access.flags.ADVANCED_AWARDS_ENABLED,content:<Awards me={view}/>},
            ]))}
            {current === "team" && showTabs([
              {key:"",label:"Board roster",visible:has("team"),content:<People me={view} onMyPhoto={(photo) => setMe({ ...me, photo })}/>},
              {key:"invites",label:"Invitations",visible:pilot("invites"),content:<Invite me={view}/>},
            ])}
            {current === "training" && showTabs([
              {key:"",label:"Required training & quests",visible:has("training"),content:<Training me={view}/>},
              {key:"lessons",label:"Lessons & builder",visible:pilot("training"),content:<Lessons me={view}/>},
            ])}
            {current === "website" && <Website me={view} />}
            {current === "emails" && <Emails />}
            {current === "plans" && <Plans me={view} />}
            {current === "finance" && showTabs([
              {key:"",label:"Purchases, SORC card & budgets",visible:has("finance"),content:<Finance me={view}/>},
              {key:"fiscal",label:"Fiscal years, spending & fundraising",visible:pilot("finance"),content:<FiscalFinance me={view}/>},
            ])}
            {current === "inventory" && <Inventory me={view} />}
            {current === "requests" && <Requests me={view} />}
            {current === "reports" && <Reports me={view} />}
            {current === "library" && pilot("library") && <Library me={view}/>}
            {current === "votes" && pilot("motions") && <Votes me={view}/>}
            {current === "access-control" && showTabs([
              {key:"",label:"Portal access & sign-in",visible:has("access-control")&&admin,content:<AccessControl refresh={()=>{void refreshAccess().catch(()=>{});}}/>},
              {key:"tools",label:"Tool permissions",visible:pilot("tools"),content:<Tools/>},
            ])}
            {current === "manage" && showTabs([
              {key:"",label:"Management & audit",visible:has("manage")&&admin,content:<Manage go={go} me={view} allowed={access.pages}/>},
              {key:"transition",label:"Joining & leaving",visible:pilot("checklists"),content:<TransitionChecklists me={view}/>},
              {key:"advisors",label:"Advisors",visible:pilot("advisors"),content:<Advisors/>},
              {key:"send",label:"Send to advisor",visible:pilot("advisors"),content:<SendToAdvisor me={view}/>},
              {key:"office",label:"Office access",visible:pilot("office"),content:<Office/>},
            ])}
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
          {items(menu.filter((m) => ["plans", "finance", "inventory", "resources", "departments", "training", "website", "emails", "manage", "library", "votes", "access-control"].includes(m.id)), (on) => `flex min-h-13 items-center gap-4 rounded-2xl px-3 text-lg ${on ? "bg-white font-semibold text-drexel-navy" : ""}`)}
          <div className="mt-4 border-t border-white/15 px-2 pt-5">{account}</div>
        </div>
      </dialog>
      {searching && <Command key={accessKey} pages={menu} allowed={resourcesAllowed.filter(p=>can(p as Section))} go={go} onClose={() => setSearching(false)} />}
    </div>
  );
}

function Manage({ go, me, allowed }: { go: (s: Section) => void; me: Me; allowed:string[] }) {
  const items: { id: Section; title: string; text: string }[] = [
    { id: "team", title: "Members and access", text: "Add people, set permissions, and end access when someone leaves." },
    { id: "requests", title: "Requests", text: "Co-sponsorship requests and feedback from the public form." },
    { id: "reports", title: "Monthly reports", text: "Set aside for now. Kept here so nothing is lost." },
  ];
  return (
    <div className="space-y-8">
      <Panel title="People and records">
        <ul className="grid gap-6 sm:grid-cols-3">
          {items.filter(i=>allowed.includes(i.id)).map((i) => (
            <li key={i.id}>
              <button type="button" className="inline-flex min-h-11 items-center gap-2 text-left text-lg font-semibold text-drexel-blue hover:underline" onClick={() => go(i.id)}>{i.title}<Icon name="arrow" className="size-4" /></button>
              <p className="mt-1 text-sm text-slate-700">{i.text}</p>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Onboarding and handover">
        <Checklists me={me} />
      </Panel>
      <Audit />
    </div>
  );
}

