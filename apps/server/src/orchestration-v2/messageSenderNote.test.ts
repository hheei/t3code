import { assert, it } from "@effect/vitest";
import { ThreadId, NodeId, withMessageSenderNote } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import { verifiedMessageSenderNote } from "./messageSenderNote.ts";

it.effect("adds verified sender role and exact task generation without changing message text", () =>
  Effect.gen(function* () {
    const parent = ThreadId.make("parent");
    const child = ThreadId.make("child");
    const original = NodeId.make("old-task");
    const current = NodeId.make("new-task");
    const reads: ThreadId[] = [];
    const store = {
      getThreadShell: (id: ThreadId) =>
        Effect.sync(() => {
          reads.push(id);
          if (id === parent)
            return {
              id,
              lineage: { rootThreadId: parent, relationshipToParent: null, parentThreadId: null },
              forkedFrom: null,
            };
          if (id === child)
            return {
              id,
              lineage: {
                rootThreadId: parent,
                relationshipToParent: "subagent" as const,
                parentThreadId: parent,
              },
              forkedFrom: { type: "node" as const, nodeId: original },
            };
          return null;
        }),
    };
    const message = { createdBy: "agent", creationSource: "mcp", senderThreadId: parent } as const;
    const input = { store, receiver: child, message, text: "Fix the test." };
    const first = yield* verifiedMessageSenderNote({ ...input, run: { ordinal: 1 } });
    assert.include(
      first,
      '[t3 `task` from `parent` agent. thread_id: "parent", task_id: "old-task"]',
    );
    const followUp = yield* verifiedMessageSenderNote({
      ...input,
      run: { ordinal: 2, delegatedTaskId: current },
    });
    assert.include(
      followUp,
      '[t3 `follow_up` from `parent` agent. thread_id: "parent", task_id: "new-task"]',
    );
    assert.notInclude(followUp, "old-task");
    assert.isTrue(followUp.endsWith("\n\nFix the test."));
    const unknown = { ...message, senderThreadId: ThreadId.make("unknown") };
    assert.equal(
      yield* verifiedMessageSenderNote({ ...input, message: unknown, run: { ordinal: 2 } }),
      withMessageSenderNote(unknown, input.text),
    );
    reads.length = 0;
    assert.equal(
      yield* verifiedMessageSenderNote({ ...input, text: "/compact", run: { ordinal: 2 } }),
      "/compact",
    );
    assert.equal(
      yield* verifiedMessageSenderNote({
        ...input,
        message: { createdBy: "user", creationSource: "web" },
        run: { ordinal: 2 },
      }),
      input.text,
    );
    assert.lengthOf(reads, 0);
  }),
);
