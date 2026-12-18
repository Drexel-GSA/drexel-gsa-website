"use client";

import { useState } from "react";
import { api, shrinkPhoto, upload } from "./api";
import { Icon } from "./icons";
import { LABELS } from "./profile-fields";
import { Button, Notice, Sheet, useLoad } from "./ui";

type Row = {
  page_id: string;
  name: string | null;
  title: string | null;
  department: string | null;
  action: "add" | "update" | "same" | "skip";
  reason: string | null;
  keeps_email: string | null;
  changes: { field: keyof typeof LABELS; from: string | null; to: string }[];
  photo: boolean;
  resume: boolean;
  notes: string[];
};
type Result = { state: "working" | "done" | "failed"; notes: string[] };

/** Shows what Notion would change, then brings in the people who are ticked, one at a time. */
export function NotionImport({ onChange, onClose }: { onChange: () => void; onClose: () => void }) {
  const list = useLoad(() => api<{ connected: boolean; people: Row[] }>("/notion"));
  const [off, setOff] = useState<Set<string>>(new Set());
  const [results, setResults] = useState<Record<string, Result>>({});
  const [running, setRunning] = useState(false);
  const people = list.data?.people ?? [];
  const ready = people.filter((p) => p.action === "add" || p.action === "update");
  const same = people.filter((p) => p.action === "same");
  const skipped = people.filter((p) => p.action === "skip");
  const chosen = ready.filter((p) => !off.has(p.page_id) && results[p.page_id]?.state !== "done");
  const finished = ready.filter((p) => results[p.page_id]?.state === "done").length;

  const bringIn = async (p: Row): Promise<Result> => {
    const notes: string[] = [];
    try {
      const r = await api<{ member_id: number; photo: boolean; resume: boolean }>("/notion", { method: "POST", body: { page_id: p.page_id } });
      for (const kind of ["photo", "resume"] as const) {
        if (!r[kind]) continue;
        try {
          const res = await fetch(`/api/portal/notion/file?page_id=${p.page_id}&kind=${kind}`, { credentials: "same-origin" });
          if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Notion didn't send the file.");
          const file = await res.blob();
          await upload(r.member_id, kind, kind === "photo" ? await shrinkPhoto(file) : file, decodeURIComponent(res.headers.get("x-file-name") ?? ""));
        } catch (e) {
          notes.push(`${kind === "photo" ? "Headshot" : "Resume"} not saved. ${(e as Error).message}`);
        }
      }
      return { state: "done", notes };
    } catch (e) {
      return { state: "failed", notes: [(e as Error).message] };
    }
  };
  const run = async () => {
    setRunning(true);
    for (const p of chosen) {
      setResults((r) => ({ ...r, [p.page_id]: { state: "working", notes: [] } }));
      const result = await bringIn(p);
      setResults((r) => ({ ...r, [p.page_id]: result }));
    }
    setRunning(false);
    onChange();
  };

  return (
    <Sheet label="Import from Notion" onClose={onClose} guard={() => !running || confirm("The import is still running. Stop watching it?")}>
      <div className="p-5 sm:p-8">
        <h2 className="pr-14 text-[clamp(2rem,1.5rem+1.8vw,2.9rem)] leading-[1.05]! font-medium tracking-[-0.03em]! text-drexel-navy">Import from Notion</h2>
        {!list.data && !list.error && <p role="status" className="mt-6">Reading the team database…</p>}
        {list.error && <div className="mt-6 space-y-4"><Notice>{list.error}</Notice><Button variant="quiet" onClick={list.reload}>Try again</Button></div>}
        {list.data && !list.data.connected && <Connect />}
        {list.data?.connected && (
          <>
            <p className="mt-3 max-w-prose text-lg text-slate-700">Check what would change, then import. This only reads Notion, and a blank cell there never erases anything here.</p>
            {ready.length === 0 && <p className="mt-6 text-lg font-semibold text-drexel-navy">Everyone is already up to date.</p>}
            <ul className="mt-6">
              {ready.map((p) => {
                const r = results[p.page_id];
                const added = p.changes.filter((c) => !c.from && !["name", "title", "department"].includes(c.field)).map((c) => LABELS[c.field].toLowerCase());
                const extras = [...added, ...(p.photo ? ["headshot"] : []), ...(p.resume ? ["resume"] : [])];
                return (
                  <li key={p.page_id} className="flex gap-4 border-t border-slate-200 py-4">
                    <input type="checkbox" id={`n-${p.page_id}`} className="mt-1 shrink-0" checked={!off.has(p.page_id)} disabled={running || r?.state === "done"} onChange={(e) => setOff((s) => { const n = new Set(s); if (e.target.checked) n.delete(p.page_id); else n.add(p.page_id); return n; })} />
                    <div className="min-w-0 flex-1">
                      <label htmlFor={`n-${p.page_id}`} className="text-lg font-semibold text-drexel-navy">{p.name}</label>
                      <p className="text-slate-700">{p.title && p.department && p.title.includes(p.department) ? p.title : [p.title, p.department].filter(Boolean).join(", ")}</p>
                      {p.action === "update" && p.changes.filter((c) => c.from).map((c) => <p key={c.field} className="mt-1 text-[0.95rem]">{LABELS[c.field]}: <span className="text-slate-600 line-through">{c.from}</span> becomes <strong>{c.to}</strong></p>)}
                      {extras.length > 0 && <p className="mt-1 text-[0.95rem] text-slate-600">Adds {new Intl.ListFormat("en-US").format(extras)}</p>}
                      {p.keeps_email && <p className="mt-1 text-[0.95rem] text-slate-600">Keeps signing in as {p.keeps_email}; Notion lists another email.</p>}
                      {[...p.notes, ...(r?.notes ?? [])].map((n) => <p key={n} className="mt-1 text-[0.95rem] font-semibold text-red-900">{n}</p>)}
                    </div>
                    <p role="status" className="shrink-0 font-semibold text-drexel-navy">{r ? { working: "Importing…", done: "Imported", failed: "Not imported" }[r.state] : p.action === "add" ? "New" : "Update"}</p>
                  </li>
                );
              })}
            </ul>
            {(same.length > 0 || skipped.length > 0) && (
              <details className="border-t border-slate-200 py-4">
                <summary className="min-h-8 font-semibold text-drexel-navy">{[same.length && `${same.length} up to date`, skipped.length && `${skipped.length} left out`].filter(Boolean).join(", ")}</summary>
                <ul className="mt-2 space-y-1.5">
                  {skipped.map((p) => <li key={p.page_id}><strong className="font-semibold">{p.name ?? "Untitled"}</strong>: {p.reason}</li>)}
                  {same.map((p) => <li key={p.page_id}><strong className="font-semibold">{p.name}</strong>: no changes</li>)}
                </ul>
              </details>
            )}
            <div className="sticky bottom-0 -mx-5 mt-4 -mb-5 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:-mx-8 sm:-mb-8 sm:px-8">
              {chosen.length > 0 && <Button disabled={running} onClick={() => void run()}>{running ? `Importing, ${chosen.length} to go` : `Import ${chosen.length} ${chosen.length === 1 ? "person" : "people"}`}</Button>}
              {finished > 0 && !running && <a href="#invite" onClick={onClose} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-drexel-navy px-5 text-[0.95rem] font-semibold text-white hover:bg-drexel-blue">Invite them to the portal<Icon name="arrow" className="size-4" /></a>}
              <Button variant={chosen.length || finished ? "quiet" : "primary"} onClick={onClose} disabled={running}>{finished ? "See the team" : "Close"}</Button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

function Connect() {
  const steps = [
    <>In Notion, go to Settings, then Connections, and choose to develop your own. Create an <strong>internal</strong> connection that can only <strong>read content</strong>.</>,
    <>Open the GSA Board Database as a full page. Choose ••• at the top right, then Connections, and add the connection you made.</>,
    <>On the computer that runs the portal, open a terminal in the website folder, run <code className="rounded-md bg-slate-100 px-1.5 py-0.5">npm run notion:key</code> and paste the key when it asks.</>,
    <>Restart the site, then come back here.</>,
  ];
  return (
    <>
      <p className="mt-3 max-w-prose text-lg text-slate-700">Notion isn&apos;t connected yet. This takes about five minutes, once.</p>
      <ol className="mt-5 max-w-prose list-decimal space-y-3 pl-6 text-lg marker:font-semibold">{steps.map((s, i) => <li key={i} className="pl-1.5">{s}</li>)}</ol>
      <p className="mt-5 max-w-prose rounded-2xl bg-[#f2f5f9] p-4">The key works like a password. Don&apos;t send it by email or chat.</p>
    </>
  );
}
