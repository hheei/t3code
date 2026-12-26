import * as McpSchema from "effect/ai/McpSchema";
import type { McpInvocationScope } from "./McpInvocationContext.ts";

type RecordValue = Record<string, unknown>;
type OmitRule = {
  readonly omit: (value: unknown, parent: RecordValue) => boolean;
  readonly note: string;
};
const record = (value: unknown): value is RecordValue =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const empty = (value: unknown) => Array.isArray(value) && value.length === 0;
const defaultRule = (value: unknown): OmitRule => ({
  omit: (actual) => (Array.isArray(value) ? empty(actual) : actual === value),
  note: `May be omitted when ${JSON.stringify(value)}.`,
});
const metadata: Record<string, OmitRule> = Object.fromEntries(
  Object.entries({
    displayName: null,
    inheritedOptions: [],
    options: [],
    constraints: [],
    snoozed: false,
    snoozedUntil: null,
    settledAt: null,
    pullRequestCount: 0,
    openPullRequestCount: 0,
    pullRequests: [],
    pendingBackgroundTasks: [],
    blockedOnThreadWait: false,
    waitTimedOut: false,
    hasPendingQuestion: false,
    hasPendingChildRuns: false,
    pendingApproval: null,
    remoteChild: null,
    completedAt: null,
  }).map(([key, value]) => [key, defaultRule(value)]),
);
metadata.executedModel = {
  omit: (value, parent) => typeof value === "string" && value === parent.model,
  note: "May be omitted when equal to model.",
};
metadata.childNodeId = {
  omit: (value, parent) => typeof value === "string" && value === parent.taskId,
  note: "May be omitted when equal to taskId.",
};
const disabledProvider: OmitRule = {
  omit: (_value, parent) =>
    Array.isArray(parent.constraints) &&
    parent.constraints.includes("Provider instance is disabled."),
  note: "May be omitted for a disabled provider.",
};
const features = Object.fromEntries(
  [
    "appOwnedSubagents",
    "asyncPolling",
    "cancellation",
    "batchThreadCreation",
    "threadManagement",
    "incrementalThreadRead",
  ].map((key) => [key, defaultRule(true)]),
);
type Section = {
  readonly path: ReadonlyArray<string>;
  readonly rules: Readonly<Record<string, OmitRule>>;
};
const sections = (name: string): ReadonlyArray<Section> => {
  switch (name) {
    case "delegate_task":
    case "task_status":
      return [{ path: [], rules: metadata }];
    case "orchestrator_capabilities":
      return [
        { path: [], rules: metadata },
        { path: ["features"], rules: features },
        {
          path: ["providers", "*"],
          rules: { ...metadata, models: disabledProvider, runtimeModes: disabledProvider },
        },
      ];
    case "t3_thread_list":
      return [{ path: ["threads", "*"], rules: metadata }];
    case "t3_thread_read":
      return [
        { path: ["thread"], rules: metadata },
        { path: ["recentRuns", "*"], rules: metadata },
      ];
    default:
      return [];
  }
};

// Follow only local schema references and explicitly selected object/array paths.
function schemaAt(root: RecordValue, path: ReadonlyArray<string>): RecordValue | undefined {
  let current: unknown = root;
  for (const part of [...path, undefined]) {
    const seen = new Set<unknown>();
    while (record(current) && typeof current.$ref === "string" && current.$ref.startsWith("#/")) {
      if (seen.has(current)) return undefined;
      seen.add(current);
      current = current.$ref
        .slice(2)
        .split("/")
        .reduce<unknown>(
          (node, key) =>
            record(node) ? node[key.replaceAll("~1", "/").replaceAll("~0", "~")] : undefined,
          root,
        );
    }
    if (!record(current)) return undefined;
    if (part === undefined) return current;
    current =
      part === "*"
        ? current.items
        : record(current.properties)
          ? current.properties[part]
          : undefined;
  }
}

function compactAt(
  value: unknown,
  path: ReadonlyArray<string>,
  rules: Readonly<Record<string, OmitRule>>,
): unknown {
  const [part, ...rest] = path;
  if (part === "*") {
    if (!Array.isArray(value)) return value;
    const items = value.map((item: unknown) => compactAt(item, rest, rules));
    return items.some((item, i) => item !== value[i]) ? items : value;
  }
  if (!record(value)) return value;
  if (part !== undefined) {
    const child = compactAt(value[part], rest, rules);
    return child === value[part] ? value : { ...value, [part]: child };
  }
  const omitted = Object.keys(rules).filter(
    (key) => Object.hasOwn(value, key) && rules[key]!.omit(value[key], value),
  );
  if (omitted.length === 0) return value;
  const result = { ...value };
  for (const key of omitted) delete result[key];
  return result;
}

/** Keep the typed service result intact. Advertise exactly the fields the agent view may omit. */
export function prepareResponsePolicy(
  name: string,
  original: McpSchema.ToolOutputJson | undefined,
) {
  const selected = sections(name);
  if (original === undefined || selected.length === 0) return undefined;
  const outputSchema = structuredClone(original);
  const active: Section[] = [];
  for (const { path, rules } of selected) {
    const schema = schemaAt(outputSchema, path);
    if (schema === undefined || !record(schema.properties)) continue;
    const properties = schema.properties;
    const applicable = Object.fromEntries(
      Object.entries(rules).filter(([key]) => record(properties[key])),
    );
    if (Object.keys(applicable).length === 0) continue;
    for (const [key, rule] of Object.entries(applicable)) {
      const property = schema.properties[key];
      if (!record(property)) continue;
      property.description = [property.description, rule.note]
        .filter((text) => typeof text === "string")
        .join(" ");
    }
    if (Array.isArray(schema.required))
      schema.required = schema.required.filter(
        (key) => typeof key !== "string" || !Object.hasOwn(applicable, key),
      );
    active.push({ path, rules: applicable });
  }
  if (active.length === 0) return undefined;
  return {
    outputSchema,
    compact(
      result: McpSchema.CallToolResult,
      scope: McpInvocationScope | undefined,
    ): McpSchema.CallToolResult {
      if (
        scope?.thread === undefined ||
        scope.client !== undefined ||
        // HTTP auth supplies the origin; in-process callers keep the full result.
        scope.origin === undefined ||
        result.isError ||
        !record(result.structuredContent)
      )
        return result;
      const originalContent = result.structuredContent;
      const block = result.content[0];
      if (
        result.content.length !== 1 ||
        block?.type !== "text" ||
        block.text !== JSON.stringify(originalContent)
      )
        return result;
      const compacted = active.reduce<unknown>(
        (value, section) => compactAt(value, section.path, section.rules),
        originalContent,
      );
      if (compacted === originalContent) return result;
      return new McpSchema.CallToolResult({
        ...result,
        structuredContent: compacted,
        content: [{ ...block, text: JSON.stringify(compacted) }],
      });
    },
  };
}
