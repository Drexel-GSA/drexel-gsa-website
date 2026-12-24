"use client";

import { useState } from "react";
import { api, type Me } from "./api";
import { Icon } from "./icons";
import { addressList, groupOf, GROUPS, inGroup, mailto, MAILTO_SAFE, SUBJECT, welcome, type Group, type Invitee } from "./invite-rules";
import { Button, Field, inputCls, Notice, Panel, useAction, useLoad } from "./ui";

const day = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" }).format(new Date(iso));

/** Manage → Invite to the team: the welcome email to copy into the GSA mailbox, and a record of who has had it. */
export function Invite({ me }: { me: Me }) {
  const list = useLoad(() => api<{ people: Invitee[]; canSend?: boolean }>("/members/invites"));
  const people = list.data?.people ?? [];
  const [group, setGroup] = useState<Group>("new");
  const [picked, setPicked] = useState<Set<number> | null>(null); // null: everyone in the group
  // The page only draws in the browser, after sign-in, so the address is known.
  const [link] = useState(() => (typeof window === "undefined" ? "" : `${window.location.origin}/portal/`));
  const [edited, setEdited] = useState<{ subject: string; body: string } | null>(null);
  const [marked, setMarked] = useState<{ ids: number[]; invited: boolean } | null>(null);
  const [sendNote, setSendNote] = useState<string | null>(null);
  const canSend = Boolean(list.data?.canSend);
  const save = useAction();

  const shown = inGroup(people, group);
  const chosen = shown.filter((p) => !picked || picked.has(p.id));
  const template = { subject: SUBJECT, body: welcome({ link, sender: me }) };
  const text = edited ?? template;
  const open = mailto(chosen, text.subject, text.body);
  const count = (g: Group) => inGroup(people, g).length;
  const pick = (g: Group) => (setGroup(g), setPicked(null), setMarked(null));
  const toggle = (id: number, on: boolean) =>
    setPicked(() => {
      const next = new Set(picked ?? shown.map((p) => p.id));
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const mark = (ids: number[], invited: boolean) =>
    void save.run(() => api("/members/invites", { method: "POST", body: { ids, invited } }), () => {
      setMarked(invited ? { ids, invited } : null);
      setPicked(null);
      list.reload();
    });
  const sendNow = (ids: number[]) =>
    void save.run(() => api<{ sent: number; failed: string[] }>("/members/invites", { method: "POST", body: { ids, invited: true, send: { subject: text.subject, body: text.body } } }), (r) => {
      setSendNote(`Sent to ${r.sent}.${r.failed.length ? ` Not sent: ${r.failed.join("; ")}` : ""}`);
      setMarked(r.sent ? { ids, invited: true } : null);
      setPicked(null);
      list.reload();
    });
  const plural = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

  return (
    <div className="space-y-8">
      <Panel title="1. Choose who to invite">
        <p className="-mt-3 mb-5 max-w-prose text-slate-700">
          {canSend ? "The portal can send this email for you, one copy to each person, from the GSA's address. Or you" : "Nothing is sent from the portal. You"} copy the email below into a new message from the GSA mailbox, read it over, and send it yourself. Then come back and mark them as invited, so everyone can see who still needs one.
        </p>
        {list.error && <Notice>{list.error}</Notice>}
        <div role="tablist" aria-label="Who to show" className="flex flex-wrap gap-2">
          {GROUPS.map((g) => (
            <button key={g.id} type="button" role="tab" aria-selected={group === g.id} onClick={() => pick(g.id)} className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-semibold ${group === g.id ? "bg-drexel-navy text-white" : "bg-white text-drexel-navy hover:bg-[#e6eef7]"}`}>
              {g.label}<span className={`rounded-full px-2 text-sm ${group === g.id ? "bg-white/20" : "bg-[#e6eef7]"}`}>{list.data ? count(g.id) : "…"}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-slate-600">{GROUPS.find((g) => g.id === group)!.hint}</p>
        {marked && (
          <div className="mt-4">
            <Notice kind="ok">
              Marked {plural(marked.ids.length)} as invited. It’s on their joining checklist too.{" "}
              <button type="button" className="font-semibold underline" onClick={() => mark(marked.ids, false)}>Undo</button>
            </Notice>
          </div>
        )}
        {list.data && !shown.length && <p className="mt-5 text-lg font-semibold text-drexel-navy">{group === "new" ? "Everyone on the roster has been invited." : "No one here."}</p>}
        {shown.length > 0 && (
          <>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.95rem]">
              <strong className="text-drexel-navy">{chosen.length} of {shown.length} chosen</strong>
              <button type="button" className="min-h-11 font-semibold text-drexel-blue hover:underline" onClick={() => setPicked(null)}>Choose all</button>
              <button type="button" className="min-h-11 font-semibold text-drexel-blue hover:underline" onClick={() => setPicked(new Set())}>Choose none</button>
            </div>
            <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">
              {shown.map((p) => {
                const g = groupOf(p);
                return (
                  <li key={p.id} className="flex gap-3 border-t border-slate-200 py-3">
                    <input type="checkbox" id={`inv-${p.id}`} className="mt-1.5 size-4 shrink-0" checked={!picked || picked.has(p.id)} onChange={(e) => toggle(p.id, e.target.checked)} />
                    <label htmlFor={`inv-${p.id}`} className="min-w-0 flex-1">
                      <span className="block font-semibold text-drexel-navy">{p.name}</span>
                      <span className="block truncate text-[0.95rem] text-slate-700">{p.title ?? p.department ?? "Board member"}</span>
                      <span className="block truncate text-sm text-slate-600">{p.email}</span>
                      <span className="mt-0.5 block text-sm text-slate-600">
                        {g === "in" ? `Signed in ${day(p.first_seen_at!)}` : g === "waiting" ? `Invited ${day(p.invited_at!)}, hasn't signed in` : "Not invited yet"}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Panel>

      <Panel title="2. Copy the email">
        <p className="-mt-3 mb-5 max-w-prose text-slate-700">
          In Outlook, start a new message, set <strong>From</strong> to gsa@drexel.edu, and paste the addresses into <strong>Bcc</strong> so people don’t see each other’s. Edit anything below before you copy it.
        </p>
        <div className="grid gap-4">
          <Copy label={`Bcc: ${plural(chosen.length)}`} value={addressList(chosen)} rows={Math.min(4, Math.max(1, Math.ceil(chosen.length / 4)))} />
          <Copy label="Subject" value={text.subject} onEdit={(subject) => setEdited({ ...text, subject })} />
          <Copy label="Message" value={text.body} rows={20} onEdit={(body) => setEdited({ ...text, body })} />
          <Copy label="Just the portal link" value={link} />
        </div>
        {edited && <button type="button" className="mt-3 min-h-11 font-semibold text-drexel-blue hover:underline" onClick={() => setEdited(null)}>Go back to the original wording</button>}
      </Panel>

      <Panel title="3. Send it, then mark them as invited">
        <div className="flex flex-wrap items-center gap-2.5">
          {chosen.length > 0 && (
            <a href={open} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#e6eef7] px-5 text-[0.95rem] font-semibold text-drexel-navy hover:bg-[#d3e1f0]">Or open it in your email app<Icon name="out" /></a>
          )}
          {canSend && (
            <Button className="gap-2" disabled={!chosen.length || chosen.length > 50 || save.busy} onClick={() => confirm(`Send this email to ${plural(chosen.length)} now?`) && sendNow(chosen.map((p) => p.id))}>
              <Icon name="out" />{save.busy ? "Sending…" : `Send it now to ${plural(chosen.length)}`}
            </Button>
          )}
          <Button className="gap-2" variant={canSend ? "quiet" : undefined} disabled={!chosen.length || save.busy} onClick={() => mark(chosen.map((p) => p.id), true)}>
            <Icon name="check" />{save.busy ? "Saving…" : `I've sent it: mark ${plural(chosen.length)} as invited`}
          </Button>
        </div>
        {open.length > MAILTO_SAFE && <p className="mt-3 max-w-prose text-sm text-slate-600">Some email apps cut a message this long short when it’s opened this way. If any of it is missing, use the copy buttons above instead.</p>}
        <p className="mt-3 max-w-prose text-sm text-slate-600">“Open it in your email app” uses whichever account your computer sends from. Check that the From line says gsa@drexel.edu before you send.</p>
        {sendNote && <p className="mt-3 max-w-prose font-semibold text-drexel-navy" role="status">{sendNote}</p>}
        {save.error && <div className="mt-4"><Notice>{save.error}</Notice></div>}
      </Panel>
    </div>
  );
}

/** Copies text; falls back to the older way when the browser won't allow the clipboard (some locked-down or embedded browsers). */
export async function toClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

/** A field with its own copy button. Editable when onEdit is given. */
function Copy({ label, value, rows = 1, onEdit }: { label: string; value: string; rows?: number; onEdit?: (v: string) => void }) {
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const copied = copiedText === value; // editing the text after copying shows "Copy" again
  const copy = () => void toClipboard(value).then((ok) => ok && setCopiedText(value));
  const box = `${inputCls} font-[inherit] leading-relaxed ${onEdit ? "" : "bg-slate-50"}`;
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <Field label={label} className="min-w-0 flex-1">
          {rows > 1 ? (
            <textarea rows={rows} value={value} readOnly={!onEdit} onChange={(e) => onEdit?.(e.target.value)} className={box} />
          ) : (
            <input value={value} readOnly={!onEdit} onChange={(e) => onEdit?.(e.target.value)} className={box} />
          )}
        </Field>
        {rows === 1 && <CopyButton copied={copied} onClick={copy} disabled={!value} />}
      </div>
      {rows > 1 && <div className="mt-2"><CopyButton copied={copied} onClick={copy} disabled={!value} /></div>}
    </div>
  );
}

function CopyButton({ copied, onClick, disabled }: { copied: boolean; onClick: () => void; disabled: boolean }) {
  return (
    <Button variant="quiet" className="shrink-0 gap-2" onClick={onClick} disabled={disabled} aria-live="polite">
      {copied && <Icon name="check" className="size-4" />}{copied ? "Copied" : "Copy"}
    </Button>
  );
}
