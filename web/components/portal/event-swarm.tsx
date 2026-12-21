"use client";

import { useState } from "react";
import { api, ApiError, day } from "./api";
import { Button, Field, inputCls, Notice, Panel, useAction, useLoad } from "./ui";

type Hints = {
  category: "social" | "academic" | "advocacy" | "service" | "other";
  partnerships: boolean;
  volunteers: boolean;
  equipment: boolean;
  publicity: boolean;
};
const defaultHints: Hints = { category: "other", partnerships: false, volunteers: true, equipment: false, publicity: true };

type AgentStage = {
  id?: string;
  name?: string;
  agent?: string;
  role?: string;
  status: string;
  proposed?: number;
  rejected?: number;
  summary?: string;
};
type SwarmTask = {
  id: string;
  key: string;
  title: string;
  department: string;
  due: string;
  help: string;
  dependsOn: string[];
  mandatory: boolean;
  source: string;
  accepted: boolean;
};
type Run = {
  id: string;
  revision: number;
  mode: string;
  context: Record<string, unknown>;
  agents: AgentStage[];
  tasks: SwarmTask[];
  status: string;
};
type Data = { enabled: boolean; aiAvailable: boolean; revision: number; run: Run | null; canEdit?: boolean };
type PlanSnapshot = { id: number; title: string; event_date: string; department: string; level: number; needs_purchase: number; status: string };

const statusColor = (status: string) =>
  ["completed", "complete", "ok", "success", "succeeded", "accepted", "ready"].includes(status) ? "bg-emerald-100 text-emerald-900"
    : ["failed", "error", "stale"].includes(status) ? "bg-red-100 text-red-900"
      : ["fallback", "partial", "pending", "running"].includes(status) ? "bg-amber-100 text-amber-900"
        : "bg-slate-100 text-slate-700";
const pretty = (value: string) => value.replace(/[_-]/g, " ");
const statusLabel = (value: string) => pretty(value).replace(/^./, (c) => c.toUpperCase());
const stageNames: Record<string, string> = {
  coordinator: "Coordination",
  operations: "Event operations",
  policy: "Policy and approvals",
  finance: "Finance",
  communications: "Communications",
  academic: "Academic programming",
  governance: "Student governance",
  reviewer: "Review and validation",
  validator: "Review and validation",
};
const isPending = (s: string) => ["pending", "running", "generating"].includes(s);
const cannotAccept = (s: string) => isPending(s) || ["failed", "error", "stale", "superseded", "canceled"].includes(s);
const chooseFlags = [
  ["publicity", "Publicity and website preparation"],
  ["volunteers", "Volunteers"],
  ["equipment", "Equipment or lounge logistics"],
  ["partnerships", "Student organization or external partnerships"],
] as const;

/**
 * Separate from required policy checklist: this component previews supplementary
 * work from independently scoped planners, and only the organizer can request
 * acceptance of selected proposal IDs. The server enforces current permissions
 * and event revision; browser choices are not authoritative.
 */
export function EventSwarm({ plan, canEdit, onSaved }: { plan: PlanSnapshot; canEdit: boolean; onSaved: () => void }) {
  const path = `/plans/${plan.id}/swarm`;
  const versionKey = JSON.stringify([plan.id, plan.title, plan.event_date, plan.department, plan.level, plan.needs_purchase, plan.status]);
  const { data, error, reload } = useLoad(() => api<Data>(path).catch((e: unknown) => {
    // Older deployments and scoped readers may have no planner access. Don't
    // disturb the existing policy checklist because an optional route is absent.
    if (e instanceof ApiError && (e.status === 403 || e.status === 404)) return null;
    throw e;
  }), versionKey);
  const act = useAction();
  const [hintsDraft, setHints] = useState<Hints | null>(null);
  const [chosen, setChosen] = useState<{ run: string; ids: string[] }>({ run: "", ids: [] });
  const [result, setResult] = useState<{ version: string; run: Run } | null>(null);
  const [operation, setOperation] = useState<"plan" | "accept" | null>(null);
  const [notice, setNotice] = useState("");

  if (error) return <Panel title="AI task planning"><Notice>{error}</Notice><Button variant="quiet" className="mt-3" onClick={reload}>Retry loading planner</Button></Panel>;
  if (!data) return null;
  if (!data.enabled) return null;

  const run = result?.version === versionKey ? result.run : data.run;
  const editable = canEdit && data.canEdit !== false && plan.status === "planning";
  const stale = run != null && data.revision !== run.revision;
  const busy = act.busy || Boolean(run && isPending(run.status));
  const optional = run?.tasks.filter((t) => !t.mandatory) ?? [];
  const candidates = optional.filter((t) => !t.accepted);
  const accepted = optional.filter((t) => t.accepted);
  const selected = candidates.filter((t) => chosen.run === run?.id && chosen.ids.includes(t.id));
  const canSelect = editable && !stale && !!run && !cannotAccept(run.status) && !act.busy;
  const byDepartment = new Map<string, SwarmTask[]>();
  for (const task of optional) byDepartment.set(task.department, [...(byDepartment.get(task.department) ?? []), task]);
  const taskNames = new Map(run?.tasks.map((t) => [t.key, t.title]) ?? []);
  for (const task of run?.tasks ?? []) taskNames.set(task.id, task.title);
  const snapshot = run?.context;
  const contextHints = snapshot?.hints && typeof snapshot.hints === "object" ? snapshot.hints as Partial<Hints> : null;
  const hints: Hints = hintsDraft ?? { ...defaultHints, ...contextHints };
  const contextPlan = snapshot?.event && typeof snapshot.event === "object" ? snapshot.event as Record<string, unknown> : snapshot;
  const eventLabel = typeof contextPlan?.title === "string" ? contextPlan.title : plan.title;

  const generate = async () => {
    setOperation("plan");
    setNotice("");
    await act.run(async () => {
      const response = await api<{ run: Run }>(path, { method: "POST", body: { action: "plan", hints } });
      setResult({ version: versionKey, run: response.run });
      setHints(null);
      setChosen({ run: response.run.id, ids: [] });
      setNotice("Planning finished. Review and select any additional tasks you want to assign.");
      reload();
    });
    setOperation(null);
  };
  const accept = async () => {
    if (!run || !canSelect || !selected.length) return;
    setOperation("accept");
    setNotice("");
    await act.run(async () => {
      const response = await api<{ run: Run }>(path, { method: "POST", body: { action: "accept", runId: run.id, taskIds: selected.map((t) => t.id) } });
      setResult({ version: versionKey, run: response.run });
      setChosen({ run: response.run.id, ids: [] });
      setNotice("Selected tasks saved. Existing mandatory checklist steps were not replaced.");
      reload();
      onSaved();
    });
    setOperation(null);
  };
  const refresh = () => {
    setResult(null);
    setNotice("");
    reload();
  };
  const toggleTask = (id: string, checked: boolean) => {
    if (!run) return;
    setChosen((prev) => {
      const ids = prev.run === run.id ? prev.ids : [];
      return { run: run.id, ids: checked ? [...new Set([...ids, id])] : ids.filter((v) => v !== id) };
    });
  };

  return (
    <Panel title="Department task planning" actions={run ? <span className={`rounded-full px-3 py-1 text-sm font-semibold ${statusColor(stale ? "stale" : run.status)}`}>{stale ? "Event changed" : statusLabel(run.status)}</span> : undefined}>
      <div className="space-y-5">
        <p className="text-slate-700">Generate additional department tasks with specialist agents working from a shared event context. Existing GSA policy steps remain required.</p>
        {!data.aiAvailable && <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-950">Workers AI is unavailable. The planner can still use its built-in task templates.</p>}
        {editable && (
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Event category">
                <select className={inputCls} disabled={busy} value={hints.category} onChange={(e) => setHints({ ...hints, category: e.target.value as Hints["category"] })}>
                  <option value="other">Other / general</option><option value="social">Social</option><option value="academic">Academic</option><option value="advocacy">Advocacy</option><option value="service">Service / volunteering</option>
                </select>
              </Field>
              <div className="rounded-xl bg-slate-50 p-3 text-sm">
                <p className="font-semibold text-drexel-navy">Shared context</p>
                <p className="mt-1 text-slate-700 break-words">{plan.title}</p>
                <p className="text-slate-600">{day(plan.event_date)} · Level {plan.level} · {plan.department}</p>
                <p className="text-slate-600">{plan.needs_purchase ? "Purchase required" : "No purchase marked"}</p>
              </div>
            </div>
            <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
              <legend className="mb-2 text-sm font-semibold text-drexel-navy">Planning requirements</legend>
              {chooseFlags.map(([key, label]) => <label key={key} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 shrink-0" checked={hints[key]} onChange={(e) => setHints({ ...hints, [key]: e.target.checked })} />{label}</label>)}
            </fieldset>
            <div className="flex flex-wrap items-center gap-2">
              <Button disabled={busy} onClick={generate}>{operation === "plan" && act.busy ? "Planning…" : run ? "Regenerate task proposals" : "Generate task proposals"}</Button>
              {run && <Button variant="quiet" disabled={act.busy} onClick={refresh}>Refresh status</Button>}
            </div>
            {operation === "plan" && act.busy && <p role="status" className="text-sm text-slate-600">Preparing shared context, running specialists and validating their suggestions. No tasks are assigned yet.</p>}
          </div>
        )}
        {act.error && <Notice>{act.error}</Notice>}
        {notice && !act.error && <Notice kind="ok">{notice}</Notice>}
        {run && (
          <>
            {stale && <Notice>The event changed after these suggestions were generated. Regenerate the plan before assigning more tasks.</Notice>}
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-drexel-navy">Shared context used by this run</h3>
                  <p className="mt-1 break-words text-sm text-slate-700">{eventLabel} · Revision {run.revision}</p>
                  {contextHints && <p className="mt-1 text-sm text-slate-600">Category: {contextHints.category ?? "general"}{chooseFlags.filter(([k]) => contextHints[k]).map(([, label]) => ` · ${label}`).join("")}</p>}
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-700">{statusLabel(run.mode)}</span>
              </div>
              {run.agents.length > 0 && (
                <ul aria-label="Specialist results" className="divide-y divide-slate-100">
                  {run.agents.map((agent, index) => {
                    const key = agent.id ?? agent.agent ?? agent.name ?? agent.role ?? `specialist-${index + 1}`;
                    return <li key={`${key}-${index}`} className="flex flex-wrap items-start justify-between gap-2 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-drexel-navy">{agent.name ?? stageNames[key] ?? statusLabel(key)}</p>
                        {typeof agent.proposed === "number" && <p className="text-sm text-slate-600">{agent.proposed} additional suggestions{agent.rejected ? ` · ${agent.rejected} rejected` : ""}</p>}
                        {agent.summary && <p className="break-words text-sm text-slate-600">{agent.summary}</p>}
                      </div>
                      <span className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${statusColor(agent.status)}`}>{statusLabel(agent.status)}</span>
                    </li>;
                  })}
                </ul>
              )}
              {Array.isArray(snapshot?.warnings) && snapshot.warnings.filter((w): w is string => typeof w === "string").map((w,i)=><p key={i} className="text-sm text-amber-900">{w}</p>)}
              {run.tasks.some((t) => t.mandatory) && <p className="border-t border-slate-100 pt-2 text-sm text-slate-600">The run considered {run.tasks.filter((t) => t.mandatory).length} mandatory policy steps from the existing checklist. Those steps remain in the event plan.</p>}
            </div>
            {candidates.length > 0 && canSelect && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-drexel-navy">{selected.length} of {candidates.length} available proposals selected</p>
                <Button variant="quiet" onClick={() => setChosen({ run: run.id, ids: selected.length === candidates.length ? [] : candidates.map((t) => t.id) })}>{selected.length === candidates.length ? "Clear selection" : "Select all proposals"}</Button>
              </div>
            )}
            {optional.length === 0 && <p className="text-sm text-slate-600">No additional proposals were generated. The existing checklist remains available.</p>}
            {[...byDepartment.entries()].map(([department, tasks]) => (
              <div key={department} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 p-3">
                  <h3 className="font-semibold text-drexel-navy">{department}</h3>
                  <span className="text-sm text-slate-600">{tasks.filter((t) => t.accepted).length} of {tasks.length} assigned</span>
                </div>
                <ul className="divide-y divide-slate-100">
                  {tasks.map((task) => (
                    <li key={task.id} className="flex gap-3 p-3">
                      {canSelect && !task.accepted && <input type="checkbox" className="mt-1 shrink-0" aria-label={`Select ${task.title}`} checked={selected.some((t) => t.id === task.id)} onChange={(e) => toggleTask(task.id, e.target.checked)} />}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-1">
                          <p className="break-words font-semibold text-drexel-navy">{task.title}</p>
                          {task.accepted && <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-sm font-semibold text-emerald-900">Assigned</span>}
                        </div>
                        {task.help && <p className="break-words text-sm text-slate-700">{task.help}</p>}
                        <p className="mt-1 text-sm text-slate-600">Due {/^\d{4}-\d{2}-\d{2}$/.test(task.due) ? day(task.due) : task.due} · {statusLabel(task.source)}</p>
                        {task.dependsOn?.length > 0 && <p className="mt-1 break-words text-xs text-slate-600">After: {task.dependsOn.map((id) => taskNames.get(id) ?? pretty(id)).join(", ")}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {accepted.length > 0 && <p className="text-sm text-emerald-900">{accepted.length} additional tasks from this run are assigned.</p>}
            {canSelect && candidates.length > 0 && <div className="space-y-2">
              <p className="text-sm text-slate-700">Only selected proposals will be assigned. Check the dates and dependencies before confirming.</p>
              <Button disabled={act.busy || selected.length === 0} onClick={accept}>{operation === "accept" && act.busy ? "Saving…" : `Confirm and assign ${selected.length} tasks`}</Button>
            </div>}
          </>
        )}
      </div>
    </Panel>
  );
}
