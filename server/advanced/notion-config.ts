import type { Env } from "../types.ts";

/** The calendar and library are independent, explicitly approved data sources. */
export function advancedNotionSetup(env: Env, kind: "calendar" | "docs" | "finance") {
  // Finance may use its own connection (another workspace); the calendar and library share NOTION_WRITE_TOKEN.
  const key = kind === "finance" ? env.NOTION_FINANCE_TOKEN?.trim() || env.NOTION_WRITE_TOKEN : env.NOTION_WRITE_TOKEN;
  const token = env.ADVANCED_NOTION_ENABLED === "true" ? key?.trim() : undefined;
  const source = (kind === "calendar" ? env.NOTION_CALENDAR_SOURCE : kind === "docs" ? env.NOTION_DOCS_SOURCE : env.NOTION_FINANCE_SOURCE)?.trim();
  if (!token || !source || token === env.NOTION_TOKEN?.trim() || token === env.WORKFLOW_NOTION_TOKEN?.trim()) return null;
  const normalize = (s?: string) => s?.trim().replace(/-/g, "").toLowerCase();
  const others = kind === "calendar" ? [env.NOTION_DOCS_SOURCE, env.NOTION_FINANCE_SOURCE] : kind === "docs" ? [env.NOTION_CALENDAR_SOURCE, env.NOTION_FINANCE_SOURCE] : [env.NOTION_CALENDAR_SOURCE, env.NOTION_DOCS_SOURCE];
  if ([...others, env.NOTION_TEAM_SOURCE, env.WORKFLOW_NOTION_EVENTS_SOURCE, env.WORKFLOW_NOTION_TASKS_SOURCE, env.WORKFLOW_NOTION_REQUESTS_SOURCE, env.WORKFLOW_NOTION_WEBSITE_SOURCE].some(s => s && normalize(s) === normalize(source))) return null;
  return { token, source };
}
