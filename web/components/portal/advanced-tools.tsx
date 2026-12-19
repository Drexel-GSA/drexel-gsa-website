"use client";

import { useState } from "react";
import { Button, Notice, useLoad } from "./ui";
import { api, type Me } from "../portal-advanced/api";
import { Finance } from "../portal-advanced/finance";
import { Awards } from "../portal-advanced/awards";
import { Calendar } from "../portal-advanced/calendar";
import { CalendarControl } from "../portal-advanced/calendar-control";
import { Checklists } from "../portal-advanced/checklists";
import { Departments } from "../portal-advanced/departments";
import { Training } from "../portal-advanced/training";
import { Library } from "../portal-advanced/library";
import { Votes } from "../portal-advanced/votes";
import { Advisors } from "../portal-advanced/advisors";
import { Office } from "../portal-advanced/office";
import { Tools } from "../portal-advanced/tools";
import { Invite } from "../portal-advanced/invite";

export function AdvancedTools({ me, allowed }: { me: Me; allowed:string[] }) {
  const status = useLoad(() => api<{ enabled: boolean; awards: boolean; notion: boolean }>("/status"));
  const [selected, setSection] = useState(() => typeof window !== "undefined" && window.location.hash.startsWith("#library") ? "Documents" : "Finance");
  if (!status.data) return <Notice>{status.error || "Checking advanced tools…"}</Notice>;
  if (!status.data.enabled) return <Notice>Advanced tools are off until the staging migrations and review are complete. Existing portal tools continue to work.</Notice>;
  const keys:Record<string,string> = {"Finance":"finance","Calendar":"calendar","Calendar access":"calendar-control","Checklists":"checklists","Departments":"departments","Lessons":"training","Documents":"library","Votes":"motions","Advisors":"advisors","Office access":"office","Tool permissions":"tools","Invites":"invites","Awards":"awards"};
  const pages = Object.keys(keys).filter(p=>allowed.includes("advanced-"+keys[p])&&(p!=="Awards"||status.data?.awards));
  const section=pages.includes(selected)?selected:pages[0];
  if(!section)return <Notice>No advanced modules are available to your account.</Notice>;
  return <div className="space-y-6">
    <p className="text-sm text-slate-600">Admin pilot. Finance, calendar, and lessons use separate records from the existing portal. Applications and receipt uploads are disabled. Votes do not change the roster.</p>
    <nav aria-label="Advanced tools" className="flex flex-wrap gap-2">{pages.map(p => <Button key={p} variant={p === section ? "primary" : "quiet"} onClick={() => {setSection(p); if (p !== "Documents" && window.location.hash.startsWith("#library")) window.location.hash = "advanced";}}>{p}</Button>)}</nav>
    {section === "Finance" && <Finance me={me} />}
    {section === "Calendar" && <Calendar me={me} />}
    {section === "Calendar access" && <CalendarControl />}
    {section === "Checklists" && <Checklists me={me} />}
    {section === "Departments" && <Departments me={me} />}
    {section === "Lessons" && <Training me={me} />}
    {section === "Documents" && <Library me={me} />}
    {section === "Votes" && <Votes me={me} />}
    {section === "Advisors" && <Advisors />}
    {section === "Office access" && <Office />}
    {section === "Tool permissions" && <Tools />}
    {section === "Invites" && <Invite me={me} />}
    {section === "Awards" && status.data.awards && <Awards me={me} />}
  </div>;
}
