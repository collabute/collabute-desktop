import { describe, expect, it } from "bun:test";
import type {
  Artifact,
  AssistantMessagePart,
  ChatMessage,
} from "@renderer/features/chat/components/types";
import {
  assertConfirmActionSucceeded,
  getNextConfirmationState,
  getStaleReviewTextChunkIds,
  patchArtifactsByPendingId,
  runChatConfirmation,
  type ChatConfirmActionResponse,
} from "./chat-confirmation";

function buildTaskArtifact(overrides?: Partial<Artifact>): Artifact {
  return {
    id: "tool-1",
    type: "task_preview",
    status: "complete",
    toolName: "prepareCreateTask",
    data: {
      type: "task_preview",
      action: "create",
      pendingId: "pending-1",
      requiresConfirmation: true,
      task: {
        title: "Contract collection update",
      },
      confirmationState: "pending",
    },
    ...overrides,
  };
}

function buildMessage(overrides?: Partial<ChatMessage>): ChatMessage {
  return {
    id: "assistant-1",
    role: "assistant",
    content: "",
    timestamp: 1,
    artifacts: [buildTaskArtifact()],
    ...overrides,
  };
}

describe("assertConfirmActionSucceeded", () => {
  it("allows successful confirm responses", () => {
    const response: ChatConfirmActionResponse = {
      success: true,
      result: { type: "task_executed" },
    };

    expect(assertConfirmActionSucceeded(response)).toBe(response);
  });

  it("throws when the confirm callback reports failure", () => {
    expect(() =>
      assertConfirmActionSucceeded({
        success: false,
        error: "Linear request failed",
      })
    ).toThrow("Linear request failed");
  });

  it("throws when the result payload contains an execution error", () => {
    expect(() =>
      assertConfirmActionSucceeded({
        success: true,
        result: {
          type: "task_executed",
          error: "Assignee not found",
        },
      })
    ).toThrow("Assignee not found");
  });

  it("accepts successful cancel responses", () => {
    const response: ChatConfirmActionResponse = {
      success: true,
      result: { type: "task_cancelled" },
    };

    expect(assertConfirmActionSucceeded(response)).toBe(response);
  });
});

describe("patchArtifactsByPendingId", () => {
  it("supports the shared task confirm flow pending -> executing -> done", () => {
    let messages = [buildMessage()];

    messages = patchArtifactsByPendingId(messages, "pending-1", {
      confirmationState: "executing",
      confirmationResult: undefined,
      confirmationError: undefined,
    });

    expect(
      (
        messages[0]?.artifacts?.[0]?.data as {
          confirmationState?: string;
        }
      ).confirmationState
    ).toBe("executing");

    messages = patchArtifactsByPendingId(messages, "pending-1", {
      confirmationState: getNextConfirmationState(true, {
        type: "task_executed",
      }),
      confirmationResult: { type: "task_executed" },
      confirmationError: undefined,
    });

    expect(
      (
        messages[0]?.artifacts?.[0]?.data as {
          confirmationState?: string;
        }
      ).confirmationState
    ).toBe("done");
  });

  it("keeps the artifact pending and records the surfaced error on failed confirm", () => {
    const messages = patchArtifactsByPendingId([buildMessage()], "pending-1", {
      confirmationState: "pending",
      confirmationResult: {
        type: "task_executed",
        error: "Workspace member not found",
      },
      confirmationError: "Workspace member not found",
    });

    expect(
      (
        messages[0]?.artifacts?.[0]?.data as {
          confirmationState?: string;
          confirmationError?: string;
        }
      ).confirmationState
    ).toBe("pending");
    expect(
      (
        messages[0]?.artifacts?.[0]?.data as {
          confirmationError?: string;
        }
      ).confirmationError
    ).toBe("Workspace member not found");
  });

  it("marks cancelled confirms as cancelled", () => {
    const messages = patchArtifactsByPendingId([buildMessage()], "pending-1", {
      confirmationState: getNextConfirmationState(false, {
        type: "task_cancelled",
      }),
      confirmationResult: { type: "task_cancelled" },
      confirmationError: undefined,
    });

    expect(
      (
        messages[0]?.artifacts?.[0]?.data as {
          confirmationState?: string;
        }
      ).confirmationState
    ).toBe("cancelled");
  });
});

describe("runChatConfirmation", () => {
  it("applies executing then done patches on success", async () => {
    const patches: Array<{ confirmationState: string }> = [];

    const response = await runChatConfirmation({
      pendingId: "pending-1",
      confirmed: true,
      confirmAction: async () => ({
        success: true,
        result: { type: "task_executed" },
      }),
      inFlightConfirmations: new Map<string, Promise<ChatConfirmActionResponse>>(),
      applyPatch: (patch) => patches.push(patch),
    });

    expect(response.success).toBe(true);
    expect(patches).toEqual([
      {
        confirmationState: "executing",
        confirmationResult: undefined,
        confirmationError: undefined,
      },
      {
        confirmationState: "done",
        confirmationResult: { type: "task_executed" },
        confirmationError: undefined,
      },
    ]);
  });

  it("keeps the artifact pending and preserves the error code on failure", async () => {
    const patches: Array<{
      confirmationState: string;
      confirmationResult?: Record<string, unknown>;
      confirmationError?: string;
    }> = [];

    const response = await runChatConfirmation({
      pendingId: "pending-1",
      confirmed: true,
      confirmAction: async () => ({
        success: true,
        result: {
          type: "task_executed",
          error: "Default team missing",
          code: "default_team_missing",
        },
      }),
      inFlightConfirmations: new Map<string, Promise<ChatConfirmActionResponse>>(),
      applyPatch: (patch) => patches.push(patch),
    });

    expect(response.success).toBe(false);
    expect(response.error).toBe("Default team missing");
    expect(patches.at(-1)).toEqual({
      confirmationState: "pending",
      confirmationResult: {
        type: "task_executed",
        error: "Default team missing",
        code: "default_team_missing",
      },
      confirmationError: "Default team missing",
    });
  });

  it("reuses the in-flight confirmation promise for duplicate confirms", async () => {
    const patches: Array<{ confirmationState: string }> = [];
    const inFlightConfirmations = new Map<
      string,
      Promise<ChatConfirmActionResponse>
    >();
    let confirmCalls = 0;

    const confirmAction = async () => {
      confirmCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return {
        success: true,
        result: { type: "bulk_task_executed", created: [{ key: "COL-1" }] },
      } satisfies ChatConfirmActionResponse;
    };

    const firstCall = runChatConfirmation({
      pendingId: "pending-1",
      confirmed: true,
      confirmAction,
      inFlightConfirmations,
      applyPatch: (patch) => patches.push(patch),
    });

    const secondCall = runChatConfirmation({
      pendingId: "pending-1",
      confirmed: true,
      confirmAction,
      inFlightConfirmations,
      applyPatch: (patch) => patches.push(patch),
    });

    const [firstResponse, secondResponse] = await Promise.all([
      firstCall,
      secondCall,
    ]);

    expect(confirmCalls).toBe(1);
    expect(firstResponse).toEqual(secondResponse);
    expect(patches).toEqual([
      {
        confirmationState: "executing",
        confirmationResult: undefined,
        confirmationError: undefined,
      },
      {
        confirmationState: "done",
        confirmationResult: {
          type: "bulk_task_executed",
          created: [{ key: "COL-1" }],
        },
        confirmationError: undefined,
      },
    ]);
    expect(inFlightConfirmations.size).toBe(0);
  });
});

describe("getStaleReviewTextChunkIds", () => {
  function buildResolvedTaskArtifact(overrides?: Partial<Artifact>): Artifact {
    return buildTaskArtifact({
      data: {
        type: "task_preview",
        action: "create",
        pendingId: "pending-1",
        requiresConfirmation: true,
        task: { title: "Contract collection update" },
        confirmationState: "done",
      },
      ...overrides,
    });
  }

  it("marks only the trailing text chunk in the span as stale, keeping earlier chunks visible", () => {
    const parts: AssistantMessagePart[] = [
      {
        id: "tool-result-1",
        type: "tool_result",
        toolCallId: "tool-1",
        toolName: "prepareCreateTask",
      },
      { id: "text-1", type: "text_chunk", text: "Here's a summary of what changed." },
      { id: "text-2", type: "text_chunk", text: "Want me to go ahead and create it?" },
    ];

    const staleIds = getStaleReviewTextChunkIds({
      assistantParts: parts,
      artifacts: [buildResolvedTaskArtifact()],
    });

    expect(staleIds.has("text-1")).toBe(false);
    expect(staleIds.has("text-2")).toBe(true);
    expect(staleIds.size).toBe(1);
  });

  it("stops scanning for the trailing chunk at the next tool_call", () => {
    const parts: AssistantMessagePart[] = [
      {
        id: "tool-result-1",
        type: "tool_result",
        toolCallId: "tool-1",
        toolName: "prepareCreateTask",
      },
      { id: "text-1", type: "text_chunk", text: "Want me to go ahead?" },
      {
        id: "tool-call-2",
        type: "tool_call",
        toolCallId: "tool-2",
        toolName: "prepareCreateTask",
      },
      { id: "text-2", type: "text_chunk", text: "Unrelated later narration." },
    ];

    const staleIds = getStaleReviewTextChunkIds({
      assistantParts: parts,
      artifacts: [buildResolvedTaskArtifact()],
    });

    expect(staleIds.has("text-1")).toBe(true);
    expect(staleIds.has("text-2")).toBe(false);
  });

  it("returns no stale ids while the review artifact is still pending", () => {
    const parts: AssistantMessagePart[] = [
      {
        id: "tool-result-1",
        type: "tool_result",
        toolCallId: "tool-1",
        toolName: "prepareCreateTask",
      },
      { id: "text-1", type: "text_chunk", text: "Want me to go ahead?" },
    ];

    const staleIds = getStaleReviewTextChunkIds({
      assistantParts: parts,
      artifacts: [buildTaskArtifact()],
    });

    expect(staleIds.size).toBe(0);
  });
});
