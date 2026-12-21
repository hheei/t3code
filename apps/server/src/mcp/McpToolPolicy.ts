import type { McpInvocationScope } from "./McpInvocationContext.ts";

export type ToolMode = "eager" | "deferred" | "hidden" | "disabled";

const core = new Set([
  "orchestrator_capabilities",
  "delegate_task",
  "task_status",
  "tool_search",
  "tool_call",
]);
const hidden = new Set([
  "t3_pending_request",
  "write_pull_request_guides",
  "read_pull_request_guide",
]);
const childDisabled = new Set([
  "watch_pull_request",
  "unwatch_pull_request",
  "schedule_task",
  "delete_scheduled_task",
  "run_scheduled_task_now",
  "t3_mcp_server_update",
  "t3_environment_preferences_update",
]);
const childHidden = new Set([
  "delegate_task",
  "t3_thread_launch",
  "create_threads",
  "t3_thread_configure",
  "t3_thread_transfer",
  "t3_thread_handoff",
  "t3_queue",
  "list_scheduled_tasks",
]);

/** Applies only to agent credentials; paired MCP clients retain upstream authorization. */
export function toolMode(name: string, scope: McpInvocationScope | undefined): ToolMode {
  if (scope?.thread === undefined) return "deferred";
  if (
    (name.startsWith("preview_") || name.startsWith("t3_preview_")) &&
    !scope.capabilities.has("preview")
  )
    return "disabled";
  if (name.startsWith("device_") && !scope.capabilities.has("device")) return "disabled";
  if (scope.thread.subagent === true && childDisabled.has(name)) return "disabled";
  if (
    hidden.has(name) ||
    name.startsWith("t3_theme_") ||
    name.startsWith("t3_project_") ||
    name.startsWith("t3_worktree_")
  )
    return "hidden";
  if (
    scope.thread.subagent === true &&
    (childHidden.has(name) || name.startsWith("t3_environment_"))
  )
    return "hidden";
  if (scope.thread.subagent === true)
    return name === "tool_search" || name === "tool_call" ? "eager" : "deferred";
  return core.has(name) ? "eager" : "deferred";
}

export const discoverable = (mode: ToolMode) => mode === "eager" || mode === "deferred";
export const callable = (mode: ToolMode) => mode !== "disabled";
