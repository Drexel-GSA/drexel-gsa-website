"use client";

import { useState } from "react";
import { api, dollars, thisMonth, when, type Me, type Report, type Rollup } from "./api";
import { Button, Field, inputCls, Notice, Panel, useAction, useLoad } from "./ui";

export function Reports({ me }: { me: Me }) {
  const [period, setPeriod] = useState(thisMonth());
  const [department, setDepartment] = useState(me.department ?? "");
  const reports = useLoad(() => api<{ reports: Report[] }>(`/reports?period=${period}`), period);
  const rollup = useLoad(() => api<Rollup>(`/reports/rollup?period=${period}`), period);
  const save = useAction();
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const existing = reports.data?.reports.find((r) => r.department === department);

  const submit = (form: HTMLFormElement) => {
    const f = new FormData(form);
    setSaved(false);
    save.run(
      () =>
        api("/reports", {
          method: "POST",
          body: {
            period,
            department: department || undefined,
            summary: f.get("summary"),
            wins: f.get("wins") || null,
            blockers: f.get("blockers") || null,
            events_held: f.get("events_held") || null,
            attendance: f.get("attendance") || null,
            spend: f.get("spend") || null,
          },
        }),
      () => (setSaved(true), reports.reload(), rollup.reload()),
    );
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel
        title="Monthly update"
        actions={
          <label className="text-sm">
            Month{" "}
            <input type="month" value={period} onChange={(e) => e.target.value && setPeriod(e.target.value)} className="min-h-11 rounded-xl border border-slate-400/70 bg-white px-3" />
          </label>
        }
      >
        {me.role === "admin" && (
          <Field label="Department" className="mb-3">
            <input value={department} onChange={(e) => setDepartment(e.target.value)} list="departments" className={inputCls} />
            <datalist id="departments">
              {[...(rollup.data?.submitted ?? []), ...(rollup.data?.missing ?? [])].map((d) => <option key={d} value={d} />)}
            </datalist>
          </Field>
        )}
        {!department ? (
          <Notice>Your roster entry has no department. Ask a portal admin to set it.</Notice>
        ) : (
          <form
            key={`${period}-${department}-${existing?.updated_at ?? "new"}`}
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              submit(e.currentTarget);
            }}
          >
            <p className="text-sm text-slate-600">
              {department} · {existing ? `last saved ${when(existing.updated_at)} by ${existing.submitted_by}` : "not submitted yet"}
            </p>
            <Field label="Summary"><textarea name="summary" required minLength={10} maxLength={3000} rows={4} defaultValue={existing?.summary} className={inputCls} /></Field>
            <Field label="Wins (optional)"><textarea name="wins" rows={2} maxLength={2000} defaultValue={existing?.wins ?? ""} className={inputCls} /></Field>
            <Field label="Blockers or help needed (optional)"><textarea name="blockers" rows={2} maxLength={2000} defaultValue={existing?.blockers ?? ""} className={inputCls} /></Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Events held"><input name="events_held" type="number" min={0} defaultValue={existing?.events_held ?? ""} className={inputCls} /></Field>
              <Field label="Attendance"><input name="attendance" type="number" min={0} defaultValue={existing?.attendance ?? ""} className={inputCls} /></Field>
              <Field label="Spend ($)"><input name="spend" type="number" min={0} step="0.01" defaultValue={existing?.spend_cents != null ? existing.spend_cents / 100 : ""} className={inputCls} /></Field>
            </div>
            <Button type="submit" disabled={save.busy}>{existing ? "Update" : "Submit"}</Button>
            {save.error && <Notice>{save.error}</Notice>}
            {saved && <Notice kind="ok">Saved.</Notice>}
          </form>
        )}
      </Panel>

      <Panel
        title="Board rollup"
        actions={
          rollup.data && (
            <Button
              variant="quiet"
              onClick={async () => {
                await navigator.clipboard.writeText(rollup.data!.markdown);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? "Copied" : "Copy for Teams"}
            </Button>
          )
        }
      >
        {rollup.error && <Notice>{rollup.error}</Notice>}
        {rollup.data && (
          <>
            <p className="text-sm">
              <strong>{rollup.data.submitted.length}</strong> reported · <strong>{rollup.data.totals.events_held}</strong> events ·{" "}
              <strong>{rollup.data.totals.attendance}</strong> attendees · <strong>{dollars(rollup.data.totals.spend_cents)}</strong> spent
            </p>
            {rollup.data.missing.length > 0 && <p className="mt-2 text-sm text-red-900">Not yet reported: {rollup.data.missing.join(", ")}</p>}
            <pre className="mt-4 max-h-[32rem] overflow-auto bg-slate-50 p-4 text-xs whitespace-pre-wrap">{rollup.data.markdown}</pre>
          </>
        )}
      </Panel>
    </div>
  );
}

