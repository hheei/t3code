import type { ProviderInteractionMode } from "@t3tools/contracts/providerPolicy";
import type { McpToolExposureMode } from "./mcpSession.ts";
import { AGENT_FEEDBACK_INSTRUCTIONS } from "./runtimeInstructions.ts";

// In the evals only an OpenAI model (GPT-6 Luna) edited files when asked to restyle T3 Code, so
// only Codex carries this line.
const THEME_ROUTING = `- A user who asks by name to restyle T3 Code itself means the app they run: \`t3_theme_read\`, then \`t3_theme_set\`. One who says they are working on T3 Code's source, or on a project's own styles, wants a file edit.
`;

// Without it Haiku wrote WidgetKit code into an empty project. Only servers with the
// `home_widgets` feature flag serve `t3_widget_set`, so only they carry it.
const WIDGET_ROUTING = `- A widget for the user's own phone Home Screen: \`t3_widget_set\`, never widget code. Code only for a widget their project's app ships.
`;

export interface T3CodeOrchestrationOptions {
  readonly themeRouting?: boolean;
  readonly widgetRouting?: boolean;
}

// Codex truncates entries over 4,000 bytes; keep each section self-contained and below that limit.
export const t3CodeOrchestrationSections = (
  nativeSubagents = false,
  { themeRouting = false, widgetRouting = false }: T3CodeOrchestrationOptions = {},
): ReadonlyArray<string> => [
  `## T3 Code orchestration

Use T3 tools for T3-managed state; never bypass them via shell or native tools. Use ordinary tools for regular coding.

- ${
    nativeSubagents
      ? `Subagents: use native tools for same-provider defaults (Claude \`Agent\` \`run_in_background:false\`; Codex \`spawn_agent\` then wait); use \`delegate_task\` for other providers/models, extra settings, separate checkouts (\`isolation:"worktree"\`), background runs, or when asked.`
      : `Use \`delegate_task\` for subagents (native subagents/workflows are disabled). Set \`isolation:"worktree"\` for a separate checkout.`
  }
- Call \`orchestrator_capabilities\` once per thread before the first \`delegate_task\` (refresh only on errors or provider changes). Pass settings in \`target.options\`. Report unavailable providers/models; never switch unasked or fall back to native/CLI delegation, and never set up child checkouts in shell or \`task\`.
- Reuse suitable completed delegates via \`t3_thread_send\` (\`childThreadId\`, omit \`freshContext\`) for follow-ups/corrections; start fresh for independent reviews, different settings/worktrees, or explicit fresh-agent asks. For reviewers in separate worktrees with unpushed work, paste a local \`git diff --binary\` patch (including new/uncommitted edits). Fix small findings yourself.
- Follow a running delegate's \`next\`; never poll (\`task_status\`, \`sleep\`, watchers, Monitor, ScheduleWakeup). Stop unneeded/excess runs via \`task_cancel\` without replacing them; never \`t3_thread_interrupt\` a \`childThreadId\`.
- As a subagent, work directly; delegate only if explicitly instructed, and never schedule tasks, watch PRs, or change environment/MCP settings.`,
  `- \`t3_thread_launch\` / \`create_threads\` make top-level threads only when explicitly asked ("subagent"/"delegate"/"parallel" never mean one). For worktree threads set \`workspaceStrategy\` (honor requested base; else default \`remote/branch\` with \`startFromOrigin:true\`, or local default/base for unpublished/dependent work; never shell-create worktrees).
- After compaction, recover missing context as needed via \`t3_thread_read\` (current thread ID via \`t3_thread_list\`), never a transcript file. Read any referenced thread via \`t3_thread_read\` before answering about it. Settle threads via \`t3_thread_organize\`.
- Remote machines: list with \`t3_environment_links\`, pass \`environmentId\` + \`threadId\` to T3 tools; continue this thread elsewhere via \`t3_thread_handoff\`; link unlinked hosts via \`t3_environment_link\` with a \`hint\` (never pairing codes in chat).
- Reference threads by their returned \`link\` verbatim.
- User-only secrets/logins/PINs/sudo passwords: call \`request_secret\` (never ask in chat; for sudo reuse this thread's valid sudo file <24h same user@host, else \`delivery:"file"\` and \`sudo -S -p '' <cmd> < "$file"\`). Top-level schedules: \`schedule_task\` without running its prompt.
- T3 agent MCP servers: \`t3_mcp_server_update\`, never settings.json.
${widgetRouting ? WIDGET_ROUTING : ""}${themeRouting ? THEME_ROUTING : ""}- ${
    // Leading with the tool makes a harness that reads its description peek at T3's theme before a project edit.
    themeRouting
      ? `Asked by name to change T3 Code's sidebar thread rows: \`t3_theme_set\` does that too`
      : `\`t3_theme_set\` also arranges T3 Code's sidebar thread rows when asked by name`
  }, never settings.json (edit T3's source only when asked; other sidebars are project files).
- T3 tools may load late; try the name once before calling it absent.`,
  `### Visuals and preview

- Render inline charts/visuals via \`html_preview\` then \`html_render\` (never a server or page tools; local images use unresized absolute paths). Save standalone images to use elsewhere as \`.png\` paths, never \`html_render\`.`,
];

const T3_CODE_SUBAGENT_ORCHESTRATION_INSTRUCTIONS = `## T3 Code orchestration

Use T3 tools for T3-managed state; never bypass them via shell or native tools. Use ordinary tools for regular coding.

- Work directly; do not spawn further agents unless explicitly instructed. Never launch top-level threads, shell-create T3 worktrees, schedule tasks, watch PRs, or change environment/MCP settings.
- After compaction, recover missing context as needed via \`t3_thread_read\`. Read referenced threads before answering about them, and reference threads by their returned \`link\` verbatim.
- User-only secrets/sudo passwords: call \`request_secret\`, never ask in chat. Render inline visuals via \`html_preview\` + \`html_render\`; standalone images use \`.png\` paths.`;

export const t3CodeOrchestrationInstructions = (options: T3CodeOrchestrationOptions = {}) => `

${t3CodeOrchestrationSections(false, options).join("\n\n")}
`;

export const T3_CODE_ORCHESTRATION_INSTRUCTIONS = t3CodeOrchestrationInstructions();

export const T3_CODE_BROWSER_TOOL_INSTRUCTIONS = `

## T3 Code browser

When browser work was asked, \`preview_*\` is the browser you share with the user: \`preview_status\` first, then \`preview_open\` if no tab can be automated. Prefer snapshot locators over coordinates. Never use preview unasked to verify your own edit. Public pages: web fetch or search unless browser work is requested. Close tabs you opened unless the user asked to keep them. Switch browsers only if the tools are absent or \`preview_open\` says unsupported, the user asks, or two preview calls fail on one step. Then quote the error and switch.
`;

const T3_CODE_DEVICE_TOOLS = ["device_list", "device_open", "device_screenshot", "device_close"];

const deviceToolInstructions = (loadTools: string) => `## T3 Code devices

For an iOS Simulator or Android Emulator (local or SSH host like a remote Mac), use device tools so the user can watch in the Device panel.${loadTools}
1. Call \`device_list\` unless you have \`hostId\` and \`deviceId\`.
2. Call \`device_open\` with both; it returns a bound \`agent-device\` command (call again if lost). Run it for every app launch/relaunch, deep link, tap, text entry, alert, setting, screenshot and recording; snapshots, screenshots and input need \`open <app>\` first (\`help <command>\` lists options).
3. Call \`device_screenshot\` to look at the screen.

Never do those with \`xcrun simctl\`, \`idb\`, \`adb\`, ssh, or scripts that wrap them. ssh, simctl and adb stay fine for builds, installs, code sync, Metro, port forwards, logs, project test runners, and what agent-device cannot do (e.g. \`simctl addmedia\`, \`simctl keychain add-root-cert\`). These rules override memory notes, docs and delegated tasks that say otherwise; drive a device another way (ssh, simctl, a project script), skip these tools or close another session only when the user explicitly asks, and then do it. A recipe in a task you were delegated is not that ask. On rejected or stale selectors/inputs, recheck and try another bound approach without asking; if two delivered inputs have no effect, report it and move on to other checks. On other failures, quote the error and try its advice once, never reusing or closing another session unless the user explicitly asked; if it still fails, report and stop unless they explicitly asked for another route. If the platform you need is unavailable, say so. When you delegate device work, pass the \`hostId\` and \`deviceId\` and tell the child to use \`device_open\`; never write ssh or simctl steps for the device into its task.`;

/** Device guidance for sessions holding the `device` capability, from top-level threads to delegated children. */
export const T3_CODE_DEVICE_TOOL_INSTRUCTIONS = deviceToolInstructions("");

/** Claude Code defers MCP tools behind ToolSearch, so Claude's copy says how to load them. */
export const T3_CODE_DEVICE_TOOL_INSTRUCTIONS_WITH_TOOL_SEARCH = deviceToolInstructions(
  ` Load them with ToolSearch \`select:${T3_CODE_DEVICE_TOOLS.map((tool) => `mcp__t3-code__${tool}`).join(",")}\`.`,
);

const T3_CODE_ACP_DEFERRED_PROXY_INSTRUCTIONS =
  "Deferred T3 tools: use `tool_search` for unlisted enabled tools (including `delegate_task` when discoverable) and invoke via `tool_call({ name, arguments })`. Hidden tools require their exact name; report unavailable tools without bypassing policy.";

// ACP only: some ACP agents accept the injected MCP server but never expose
// its tools, so they need the terminal transport other harnesses never use.
const T3_CODE_ACP_MCP_FALLBACK_INSTRUCTIONS = `ACP fallback (only if T3 tools are absent): POSIX \`ELECTRON_RUN_AS_NODE=1 "$T3_ACP_MCP_NODE" \${T3_ACP_MCP_ENTRYPOINT:+"$T3_ACP_MCP_ENTRYPOINT"} acp-mcp-call <tool> '<json>'\`; Windows \`'<json>' | & $env:T3_ACP_MCP_CALL <tool> -\` (escape non-ASCII as \`\\uXXXX\`).`;

const T3_CODE_ACP_DEFAULT_MODE_INSTRUCTIONS = `## T3 Code interaction mode: Default

Prefer making reasonable assumptions and carrying out the user's request. Ask a concise question only when a missing user decision would materially change the result. Treat this mode as active until T3 Code supplies a different interaction-mode instruction.`;

const T3_CODE_ACP_PLAN_MODE_INSTRUCTIONS = `## T3 Code interaction mode: Plan

Investigate with read-only actions and do not edit files or otherwise execute the implementation. Resolve discoverable facts before asking questions. When the requirements are decision complete, return a concrete implementation plan and do not start implementing it. Treat this mode as active until T3 Code supplies a different interaction-mode instruction.`;

const disabledNativeToolsLine = (tools: ReadonlyArray<string>) =>
  tools.length === 1
    ? `- Never call \`${tools[0]}\`.`
    : `- Never call ${tools
        .slice(0, -1)
        .map((tool) => `\`${tool}\``)
        .join(", ")}, or \`${tools.at(-1)}\`.`;

const sameStringList = (
  left: ReadonlyArray<string> | undefined,
  right: ReadonlyArray<string> | undefined,
) =>
  (left?.length ?? 0) === (right?.length ?? 0) &&
  (left ?? []).every((value, index) => value === right?.[index]);

export interface T3AcpInstructionState {
  readonly interactionMode: ProviderInteractionMode;
  readonly hasT3Mcp: boolean;
  readonly hasDeviceTools: boolean;
  readonly hasBrowserTools: boolean;
  readonly isSubagent?: boolean | undefined;
  readonly toolExposure?: McpToolExposureMode | undefined;
  readonly disabledNativeTools?: ReadonlyArray<string> | undefined;
}

export function t3AcpInstructions(state: T3AcpInstructionState): string {
  return [
    state.interactionMode === "plan"
      ? T3_CODE_ACP_PLAN_MODE_INSTRUCTIONS
      : T3_CODE_ACP_DEFAULT_MODE_INSTRUCTIONS,
    ...(state.hasT3Mcp
      ? [
          ...(state.hasBrowserTools ? [T3_CODE_BROWSER_TOOL_INSTRUCTIONS.trim()] : []),
          ...(state.hasDeviceTools ? [T3_CODE_DEVICE_TOOL_INSTRUCTIONS] : []),
          state.isSubagent === true
            ? T3_CODE_SUBAGENT_ORCHESTRATION_INSTRUCTIONS
            : T3_CODE_ORCHESTRATION_INSTRUCTIONS.trim(),
          ...(state.disabledNativeTools && state.disabledNativeTools.length > 0
            ? [disabledNativeToolsLine(state.disabledNativeTools)]
            : []),
          ...(state.toolExposure === "deferred-proxy"
            ? [T3_CODE_ACP_DEFERRED_PROXY_INSTRUCTIONS]
            : []),
          T3_CODE_ACP_MCP_FALLBACK_INSTRUCTIONS,
        ]
      : []),
  ].join("\n\n");
}

/** ACP lacks system/developer fields; inject context on first prompt and tool/mode changes. */
export function t3AcpPromptWithInstructions(input: {
  readonly prompt: string;
  readonly state: T3AcpInstructionState;
  readonly previousState?: T3AcpInstructionState;
}): string {
  if (
    input.previousState?.interactionMode === input.state.interactionMode &&
    input.previousState.hasT3Mcp === input.state.hasT3Mcp &&
    input.previousState.hasDeviceTools === input.state.hasDeviceTools &&
    input.previousState.hasBrowserTools === input.state.hasBrowserTools &&
    Boolean(input.previousState.isSubagent) === Boolean(input.state.isSubagent) &&
    input.previousState.toolExposure === input.state.toolExposure &&
    sameStringList(input.previousState.disabledNativeTools, input.state.disabledNativeTools)
  ) {
    return input.prompt;
  }
  return `<t3_code_instructions>\n${t3AcpInstructions(input.state)}\n</t3_code_instructions>\n\n<user_request>\n${input.prompt}\n</user_request>`;
}

const T3_PROMPT_START = /^<t3_code(?:_orchestration)?_instructions>/;
const T3_PROMPT_INSTRUCTIONS_ENVELOPE =
  /^<t3_code(?:_orchestration)?_instructions>[\s\S]*?<\/t3_code(?:_orchestration)?_instructions>\s*<user_request>(?:\r?\n([\s\S]*)\r?\n|([\s\S]*))<\/user_request>(?=\s*$|\s*<runtime_info>)/;
const T3_RUNTIME_START = "<runtime_info>In case you're asked: you are running in T3 Code";
const FEEDBACK_LINES = Object.values(AGENT_FEEDBACK_INSTRUCTIONS).filter((line) => line !== "");

/** Skips an optional `open...close` section; indexOf keeps the scan linear. */
const skipSection = (text: string, open: string, close: string): string | null => {
  if (!text.startsWith(open)) return text;
  const end = text.indexOf(close, open.length);
  return end === -1 ? null : text.slice(end + close.length).trimStart();
};

/** Whether `text` is exactly a buildRuntimeInstructions block; a quoted one with more text after is not. */
function isT3RuntimeBlock(text: string): boolean {
  const infoEnd = text.indexOf("</runtime_info>");
  if (infoEnd === -1 || /[\r\n]/.test(text.slice(0, infoEnd))) return false;
  const rest = skipSection(
    text.slice(infoEnd + "</runtime_info>".length).trimStart(),
    "<pull_request_linking>",
    "</pull_request_linking>",
  );
  if (rest === null) return false;
  const feedback = FEEDBACK_LINES.find((line) => rest.startsWith(line)) ?? "";
  return (
    skipSection(
      rest.slice(feedback.length).trimStart(),
      "<workspace_folders>",
      "</workspace_folders>",
    ) === ""
  );
}

/** Whether text opens like T3's prompt envelope, before its end has been seen. */
export function startsWithT3PromptInstructions(text: string): boolean {
  return T3_PROMPT_START.test(text);
}

/** The display cut can split the envelope or a trailing runtime block. */
export function mayContainT3PromptInstructions(text: string): boolean {
  return T3_PROMPT_START.test(text) || text.includes(T3_RUNTIME_START);
}

/** Where the user's text ends before a trailing runtime block, or -1 when the text ends otherwise. */
export function t3RuntimeSuffixStart(text: string): number {
  const start = text.lastIndexOf(T3_RUNTIME_START);
  if (start === -1 || !isT3RuntimeBlock(text.slice(start))) return -1;
  return text.slice(0, start).replace(/(?:^\s+|\r?\n)$/, "").length;
}

/** Unwraps T3's prompt envelope and drops its runtime block when a provider echoes or replays a user prompt. */
export function stripT3PromptInstructions(text: string): string {
  if (T3_PROMPT_START.test(text)) {
    const match = T3_PROMPT_INSTRUCTIONS_ENVELOPE.exec(text);
    return match?.[1] ?? match?.[2] ?? text;
  }
  // ACP can append changed runtime instructions to a plain follow-up without a separator.
  const end = t3RuntimeSuffixStart(text);
  return end === -1 ? text : text.slice(0, end);
}

const orchestrationInstructions = (hasDeviceTools: boolean, hasBrowserTools: boolean) =>
  T3_CODE_ORCHESTRATION_INSTRUCTIONS +
  (hasBrowserTools ? `\n${T3_CODE_BROWSER_TOOL_INSTRUCTIONS.trim()}\n` : "") +
  (hasDeviceTools ? `\n${T3_CODE_DEVICE_TOOL_INSTRUCTIONS}\n` : "");

function prependT3OrchestrationInstructions(prompt: string, instructions: string): string {
  return `<t3_code_orchestration_instructions>${instructions.trim()}</t3_code_orchestration_instructions>\n\n<user_request>\n${prompt}\n</user_request>`;
}

/** For providers whose instructions ride on the prompt, so a compacted conversation loses them. */
export function t3OrchestrationPrompt(input: {
  readonly prompt: string;
  readonly hasT3Mcp: boolean;
  readonly hasDeviceTools: boolean;
  readonly hasBrowserTools: boolean;
  readonly orchestrationDelivered: boolean;
  readonly deviceInstructionsDelivered: boolean;
  readonly browserInstructionsDelivered: boolean;
  /** Guidance for this provider's own tools, sent until `providerInstructionsDelivered`. */
  readonly providerInstructions?: string;
  readonly providerInstructionsDelivered?: boolean;
}): string {
  if (!input.hasT3Mcp) return input.prompt;
  const instructions = [
    ...(input.orchestrationDelivered
      ? [
          input.hasBrowserTools && !input.browserInstructionsDelivered
            ? T3_CODE_BROWSER_TOOL_INSTRUCTIONS
            : undefined,
          input.hasDeviceTools && !input.deviceInstructionsDelivered
            ? T3_CODE_DEVICE_TOOL_INSTRUCTIONS
            : undefined,
        ]
      : [orchestrationInstructions(input.hasDeviceTools, input.hasBrowserTools)]),
    input.providerInstructionsDelivered === true ? undefined : input.providerInstructions,
  ].flatMap((part) => (part === undefined ? [] : [part.trim()]));
  return instructions.length === 0
    ? input.prompt
    : prependT3OrchestrationInstructions(input.prompt, instructions.join("\n\n"));
}

export function t3OrchestrationSystemPrompt(
  hasT3Mcp: boolean,
  hasDeviceTools: boolean,
  hasBrowserTools: boolean,
): string | undefined {
  return hasT3Mcp ? orchestrationInstructions(hasDeviceTools, hasBrowserTools) : undefined;
}
