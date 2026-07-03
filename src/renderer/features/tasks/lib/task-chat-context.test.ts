import { describe, expect, it } from "bun:test";
import type { ChatMessage } from "@renderer/features/chat/components/types";
import {
  buildTaskOperationContext,
  shouldAttachTaskOperationContext,
} from "./task-chat-context";

function createMessage(message: Partial<ChatMessage>): ChatMessage {
  return {
    id: message.id ?? crypto.randomUUID(),
    role: message.role ?? "assistant",
    content: message.content ?? "",
    timestamp: message.timestamp ?? Date.now(),
    ...message,
  };
}

describe("shouldAttachTaskOperationContext", () => {
  it("attaches for explicit task mutation requests", () => {
    expect(
      shouldAttachTaskOperationContext({
        query: "mark all tasks as done in Linear",
        providerType: "LINEAR",
        messages: [],
      })
    ).toBe(true);
  });

  it("attaches for short confirmations when there is a pending task preview", () => {
    const messages: ChatMessage[] = [
      createMessage({
        artifacts: [
          {
            id: "task-preview-1",
            type: "task_preview",
            status: "complete",
            toolName: "prepareUpdateTask",
            data: {
              type: "task_preview",
              action: "update",
              pendingId: "pending-task-1",
              taskIdentifier: "SAH-1",
              requiresConfirmation: true,
            },
          },
        ],
      }),
    ];

    expect(
      shouldAttachTaskOperationContext({
        query: "yes",
        providerType: "LINEAR",
        messages,
      })
    ).toBe(true);
  });

  it("does not hijack short confirmations when the latest pending action is non-task", () => {
    const messages: ChatMessage[] = [
      createMessage({
        artifacts: [
          {
            id: "calendar-preview-1",
            type: "calendar_event_preview",
            status: "complete",
            toolName: "prepareCreateCalendarEvent",
            data: {
              type: "calendar_event_preview",
              pendingId: "pending-calendar-1",
              requiresConfirmation: true,
            },
          },
        ],
      }),
      createMessage({
        content: "SAH-1 is the first task to close",
        role: "user",
      }),
    ];

    expect(
      shouldAttachTaskOperationContext({
        query: "yes",
        providerType: "LINEAR",
        messages,
      })
    ).toBe(false);
  });
});

describe("buildTaskOperationContext", () => {
  it("includes provider, real pending ids, and recent task identifiers", () => {
    const messages: ChatMessage[] = [
      createMessage({
        role: "user",
        content: "Please mark SAH-1 and SAH-2 as done",
      }),
      createMessage({
        artifacts: [
          {
            id: "task-preview-1",
            type: "task_preview",
            status: "complete",
            toolName: "prepareUpdateTask",
            data: {
              type: "task_preview",
              action: "update",
              pendingId: "pending-task-1",
              taskIdentifier: "SAH-1",
              requiresConfirmation: true,
            },
          },
        ],
      }),
    ];

    const context = buildTaskOperationContext({
      providerType: "LINEAR",
      messages,
    });

    expect(context).toContain("[task_operation_context]");
    expect(context).toContain(
      "Active task provider for this conversation: LINEAR."
    );
    expect(context).toContain("pendingId=pending-task-1");
    expect(context).toContain("SAH-1");
    expect(context).toContain("SAH-2");
  });
});
