/** Shared record-level permission gates for Event Plans' supplemental tasks. */
import { inDepartment, pageScope, scopeMatches } from "./action-guard.ts";
import type { PortalData } from "./types.ts";

export type WorkflowTaskRecord = {
  id: number; title: string; department: string | null; due_on: string;
  status: "todo" | "doing" | "done" | null;
  workflow_review_required: number;
};
export type WorkflowHost = { department: string; created_by: string; status: string };
export function canViewWorkflowTask(data: PortalData, host: WorkflowHost, task: Pick<WorkflowTaskRecord,"department">) {
  const scope = pageScope(data, "plans");
  return scopeMatches(data, scope, {department:host.department,email:host.created_by}) ||
    scopeMatches(data, scope, {department:task.department});
}
export function canChangeWorkflowTask(data: PortalData, host: WorkflowHost, task: Pick<WorkflowTaskRecord,"department">) {
  if (host.status !== "planning") return false;
  const scope = pageScope(data, "plans", "edit");
  return canViewWorkflowTask(data,host,task) &&
    (data.member.role === "admin" || inDepartment(data,task.department)) &&
    scopeMatches(data,scope,{department:task.department});
}
