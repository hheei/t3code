import { expect, it } from "@effect/vitest";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import {
  OrchestratorMcpCapabilitiesResult,
  OrchestratorMcpDelegateTaskResult,
  OrchestratorMcpThreadListResult,
  OrchestratorMcpThreadReadResult,
} from "@t3tools/contracts/orchestratorMcp";
import * as McpSchema from "effect/ai/McpSchema";
import * as Schema from "effect/Schema";
import type { McpInvocationScope } from "./McpInvocationContext.ts";
import { prepareResponsePolicy } from "./McpResponsePolicy.ts";

const scope: McpInvocationScope = {
  environmentId: EnvironmentId.make("test"),
  capabilities: new Set(["orchestration"]),
  issuedAt: 1,
  requestNamespace: "test",
  origin: "http://127.0.0.1",
  thread: {
    threadId: ThreadId.make("parent"),
    providerInstanceId: ProviderInstanceId.make("codex"),
    providerSessionId: "test",
  },
  client: undefined,
};
const schemaFor = (schema: Schema.Constraint): McpSchema.ToolOutputJson => {
  const doc = Schema.toJsonSchemaDocument(schema);
  return { ...doc.schema, $defs: doc.definitions };
};
const resultFor = (data: unknown) =>
  new McpSchema.CallToolResult({
    structuredContent: data,
    content: [{ type: "text", text: JSON.stringify(data) }],
  });

it("compacts both response representations with an omission-compatible schema", () => {
  const original = schemaFor(OrchestratorMcpDelegateTaskResult);
  const policy = prepareResponsePolicy("task_status", original)!;
  const data = {
    taskId: "task",
    childNodeId: "task",
    childThreadId: "child",
    model: "gpt-5.4",
    executedModel: "gpt-5.4",
    options: [],
    hasPendingChildRuns: false,
    hasPendingQuestion: false,
    waitTimedOut: false,
    pendingApproval: null,
    status: "completed",
    workState: "result_available",
    summary: "Result",
    reuseHint: "Reuse via t3_thread_send",
  };
  const result = resultFor(data);
  const compact = policy.compact(result, scope);
  expect(compact.structuredContent).toEqual({
    taskId: "task",
    childThreadId: "child",
    model: "gpt-5.4",
    status: "completed",
    workState: "result_available",
    summary: "Result",
    reuseHint: "Reuse via t3_thread_send",
  });
  expect(compact.content).toEqual([
    { type: "text", text: JSON.stringify(compact.structuredContent) },
  ]);
  expect(policy.outputSchema.required).not.toContain("childNodeId");
  expect(policy.outputSchema.required).not.toContain("hasPendingQuestion");
  expect(policy.outputSchema.required).toContain("status");
  expect(original.required).toContain("childNodeId");
  expect(result.structuredContent).toEqual(data);
  const live = resultFor({
    ...data,
    childNodeId: "different",
    executedModel: "gpt-5.5",
    hasPendingQuestion: true,
    waitTimedOut: true,
    pendingApproval: { requestId: "approval" },
  });
  expect(policy.compact(live, scope).structuredContent).toMatchObject({
    childNodeId: "different",
    executedModel: "gpt-5.5",
    hasPendingQuestion: true,
    waitTimedOut: true,
    pendingApproval: { requestId: "approval" },
  });
  expect(policy.compact(result, undefined)).toBe(result);
  expect(policy.compact(result, { ...scope, origin: undefined })).toBe(result);
  expect(
    policy.compact(result, {
      ...scope,
      thread: undefined,
      client: { sessionId: "external", label: "peer", access: "read-only", linked: true },
    }),
  ).toBe(result);
  const failure = new McpSchema.CallToolResult({ ...result, isError: true });
  expect(policy.compact(failure, scope)).toBe(failure);
  const customText = new McpSchema.CallToolResult({
    ...result,
    content: [{ type: "text", text: "Other representation" }],
  });
  expect(policy.compact(customText, scope)).toBe(customText);
});

it("compacts capabilities while preserving non-disabled catalogs and real restrictions", () => {
  const policy = prepareResponsePolicy(
    "orchestrator_capabilities",
    schemaFor(OrchestratorMcpCapabilitiesResult),
  )!;
  const data = {
    inheritedOptions: [],
    features: {
      appOwnedSubagents: true,
      cancellation: true,
      asyncPolling: false,
      maxBatchThreads: 20,
      scheduledTasks: true,
    },
    providers: [
      {
        providerInstanceId: "codex",
        displayName: null,
        constraints: [],
        models: [
          {
            id: "gpt-5.4",
            options: [{ id: "reasoning", values: ["low", "high"], default: "high" }],
          },
        ],
        runtimeModes: ["auto"],
        canRunChildTask: true,
      },
      {
        providerInstanceId: "other",
        constraints: ["No V2 provider adapter is registered."],
        models: [{ id: "keep" }],
        runtimeModes: ["auto"],
        canRunChildTask: false,
      },
      {
        providerInstanceId: "disabled",
        displayName: null,
        constraints: ["Provider instance is disabled."],
        models: [{ id: "placeholder" }],
        runtimeModes: ["default"],
        canRunChildTask: false,
      },
    ],
  };
  const compact = policy.compact(resultFor(data), scope).structuredContent;
  expect(compact).toEqual({
    features: { asyncPolling: false, maxBatchThreads: 20, scheduledTasks: true },
    providers: [
      {
        providerInstanceId: "codex",
        models: data.providers[0]!.models,
        runtimeModes: ["auto"],
        canRunChildTask: true,
      },
      data.providers[1],
      {
        providerInstanceId: "disabled",
        constraints: ["Provider instance is disabled."],
        canRunChildTask: false,
      },
    ],
  });
  expect(JSON.stringify(compact).length).toBeLessThan(JSON.stringify(data).length);
});

it("compacts only thread metadata, not items, pagination or delivery state", () => {
  const thread = {
    threadId: "child",
    snoozed: false,
    snoozedUntil: null,
    settledAt: null,
    pendingBackgroundTasks: [],
    blockedOnThreadWait: false,
    pullRequestCount: 0,
    openPullRequestCount: 1,
    pullRequests: [{ number: 42 }],
    status: "running",
    activeRunId: "run",
  };
  const items = [
    {
      text: "Keep this text",
      options: [],
      pendingApproval: null,
      completedAt: null,
      textTruncated: true,
      nextTextOffset: 10,
    },
  ];
  const data = {
    thread,
    recentRuns: [
      {
        runId: "run",
        model: "gpt-5.4",
        executedModel: "gpt-5.4",
        completedAt: null,
        status: "running",
      },
    ],
    items,
    hasMore: true,
    nextPosition: 8,
    earlierPosition: 1,
    note: "Read next page",
  };
  const policy = prepareResponsePolicy(
    "t3_thread_read",
    schemaFor(OrchestratorMcpThreadReadResult),
  )!;
  const compact = policy.compact(resultFor(data), scope).structuredContent;
  const expectedThread = {
    threadId: "child",
    openPullRequestCount: 1,
    pullRequests: [{ number: 42 }],
    status: "running",
    activeRunId: "run",
  };
  expect(compact).toEqual({
    ...data,
    thread: expectedThread,
    recentRuns: [{ runId: "run", model: "gpt-5.4", status: "running" }],
  });
  const list = prepareResponsePolicy("t3_thread_list", schemaFor(OrchestratorMcpThreadListResult))!;
  expect(
    list.compact(resultFor({ threads: [thread], nextCursor: 10, total: 20 }), scope)
      .structuredContent,
  ).toEqual({ threads: [expectedThread], nextCursor: 10, total: 20 });
  expect(
    prepareResponsePolicy("unrelated", schemaFor(OrchestratorMcpThreadReadResult)),
  ).toBeUndefined();
});
