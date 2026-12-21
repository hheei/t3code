import {
  type OrchestrationV2ConversationMessage,
  type OrchestrationV2Run,
  type OrchestrationV2ThreadShell,
  type ThreadId,
  withMessageSenderNote,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type { ProjectionStoreV2Error } from "./ProjectionStore.ts";

const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Unknown));

type SenderMessage = Parameters<typeof withMessageSenderNote>[0] &
  Partial<Pick<OrchestrationV2ConversationMessage, "notification">>;

/** Enrich the native sender note from verified projection records; never infer a task from the latest unrelated run. */
export const verifiedMessageSenderNote = Effect.fnUntraced(function* (input: {
  readonly store: {
    readonly getThreadShell: (
      threadId: ThreadId,
    ) => Effect.Effect<
      Pick<OrchestrationV2ThreadShell, "id" | "lineage" | "forkedFrom"> | null,
      ProjectionStoreV2Error
    >;
  };
  readonly receiver: ThreadId;
  readonly run: Pick<OrchestrationV2Run, "ordinal" | "delegatedTaskId">;
  readonly message: SenderMessage;
  readonly text: string;
}) {
  const { store, receiver, run, message, text } = input;
  const original = withMessageSenderNote(message, text);
  if (
    original === text ||
    message.createdBy !== "agent" ||
    message.linkedSender !== undefined ||
    message.senderThreadId === undefined ||
    message.senderThreadId === receiver
  )
    return original;
  const sender = yield* store
    .getThreadShell(message.senderThreadId)
    .pipe(Effect.orElseSucceed(() => null));
  if (sender === null) return original;
  const role = sender.lineage.relationshipToParent ?? "parent";
  const target = yield* store.getThreadShell(receiver).pipe(Effect.orElseSucceed(() => null));
  const source = message.notification?.source;
  const resultTaskIds =
    source?.kind === "delegated_task" && source.childThreadId === sender.id
      ? source.taskIds
      : undefined;
  const isParentSend =
    target?.lineage.relationshipToParent === "subagent" &&
    target.lineage.parentThreadId === sender.id;
  const taskId = isParentSend
    ? (run.delegatedTaskId ??
      (run.ordinal === 1 && target.forkedFrom?.type === "node"
        ? target.forkedFrom.nodeId
        : undefined))
    : undefined;
  const kind =
    resultTaskIds !== undefined && message.notification?.outcome === "completed"
      ? "result"
      : isParentSend && taskId !== undefined
        ? run.ordinal === 1
          ? "task"
          : "follow_up"
        : "message";
  const fields = [
    `sender: ${encodeJson(sender.id)}`,
    `role: ${role}`,
    `kind: ${kind}`,
    ...(taskId === undefined ? [] : [`task_id: ${encodeJson(taskId)}`]),
    ...(resultTaskIds === undefined ? [] : [`task_ids: ${encodeJson(resultTaskIds)}`]),
  ];
  return `[T3 Code: agent message, not the user. ${fields.join("; ")}]${text === "" ? "" : `\n\n${text}`}`;
});
