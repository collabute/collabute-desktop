import { describe, expect, it } from "bun:test";
import type {
  Artifact,
  AssistantMessagePart,
  ChatMessage,
} from "@renderer/features/chat/components/types";
import {
  appendConfirmationContinuationMessage,
  assertConfirmActionSucceeded,
  getNextConfirmationState,
  getImplementationFollowUpTextChunkIds,
  getStaleReviewTextChunkIds,
  normalizeChatConfirmationContinuation,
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

describe("confirmation continuations", () => {
  it("prefers the canonical backend continuation contract", () => {
    expect(
      normalizeChatConfirmationContinuation(
        {
          success: true,
          result: {
            type: "company_brain_executed",
            status: "ready",
            message: "Legacy fallback",
            continuation: {
              pendingId: "pending-brain-1",
              state: "succeeded",
              message: "Saved to company brain: Planning transcript.",
              retryable: false,
              completedAt: "2026-07-29T20:00:00.000Z",
            },
          },
        },
        "pending-brain-1",
        true
      )
    ).toEqual({
      pendingId: "pending-brain-1",
      state: "succeeded",
      message: "Saved to company brain: Planning transcript.",
      retryable: false,
      completedAt: "2026-07-29T20:00:00.000Z",
    });
  });

  it("normalizes a legacy company-brain result into a visible completion", () => {
    expect(
      normalizeChatConfirmationContinuation(
        {
          success: true,
          result: {
            type: "company_brain_executed",
            action: "ingest",
            status: "ready",
            source: { title: "Planning transcript" },
          },
        },
        "pending-brain-1",
        true
      )
    ).toEqual({
      pendingId: "pending-brain-1",
      state: "succeeded",
      message: "Saved to company brain: Planning transcript.",
      retryable: false,
    });
  });

  it("appends one durable assistant message per outcome", () => {
    const continuation = {
      pendingId: "pending-brain-1",
      state: "succeeded" as const,
      message: "Saved to company brain: Planning transcript.",
      retryable: false,
      completedAt: "2026-07-29T20:00:00.000Z",
    };
    const first = appendConfirmationContinuationMessage(
      [buildMessage()],
      "pending-brain-1",
      continuation,
      1
    );
    const duplicate = appendConfirmationContinuationMessage(
      first,
      "pending-brain-1",
      continuation,
      2
    );
    const updated = appendConfirmationContinuationMessage(
      first,
      "pending-brain-1",
      {
        ...continuation,
        message: "Saved to company brain: Updated transcript title.",
      },
      3
    );

    expect(first.at(-1)).toMatchObject({
      id: "assistant-confirmation-pending-brain-1-succeeded",
      role: "assistant",
      content: "Saved to company brain: Planning transcript.",
      confirmationReceipt: {
        pendingId: "pending-brain-1",
        state: "succeeded",
        retryable: false,
      },
      timestamp: Date.parse("2026-07-29T20:00:00.000Z"),
      isStreaming: false,
    });
    expect(duplicate).toBe(first);
    expect(updated).toHaveLength(first.length);
    expect(updated.at(-1)).toMatchObject({
      content: "Saved to company brain: Updated transcript title.",
      timestamp: 3,
    });
  });

  it("replaces an in-progress receipt with the final receipt for the same action", () => {
    const inProgress = appendConfirmationContinuationMessage(
      [buildMessage()],
      "pending-brain-1",
      {
        pendingId: "pending-brain-1",
        state: "in_progress",
        message: "Still saving to company brain.",
        retryable: true,
      },
      1
    );
    const succeeded = appendConfirmationContinuationMessage(
      inProgress,
      "pending-brain-1",
      {
        pendingId: "pending-brain-1",
        state: "succeeded",
        message: "Saved to company brain.",
        retryable: false,
      },
      2
    );

    expect(succeeded).toHaveLength(inProgress.length);
    expect(
      succeeded.filter((message) =>
        message.id.startsWith("assistant-confirmation-pending-brain-1-")
      )
    ).toEqual([
      expect.objectContaining({
        id: "assistant-confirmation-pending-brain-1-succeeded",
        content: "Saved to company brain.",
        timestamp: 2,
      }),
    ]);
  });

  it("replaces a failed receipt when the user cancels the same action", () => {
    const failed = appendConfirmationContinuationMessage(
      [buildMessage()],
      "pending-brain-1",
      {
        pendingId: "pending-brain-1",
        state: "failed",
        message: "Saving failed. You can retry or cancel.",
        retryable: true,
      },
      1
    );
    const cancelled = appendConfirmationContinuationMessage(
      failed,
      "pending-brain-1",
      {
        pendingId: "pending-brain-1",
        state: "cancelled",
        message: "Company-brain import cancelled.",
        retryable: false,
      },
      2
    );

    expect(cancelled).toHaveLength(failed.length);
    expect(
      cancelled.filter((message) =>
        message.id.startsWith("assistant-confirmation-pending-brain-1-")
      )
    ).toEqual([
      expect.objectContaining({
        id: "assistant-confirmation-pending-brain-1-cancelled",
        content: "Company-brain import cancelled.",
        timestamp: 2,
      }),
    ]);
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
      inFlightConfirmations: new Map<
        string,
        Promise<ChatConfirmActionResponse>
      >(),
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
      inFlightConfirmations: new Map<
        string,
        Promise<ChatConfirmActionResponse>
      >(),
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

  it("emits the canonical continuation exactly once for a confirmed action", async () => {
    const continuations: Array<{
      state: string;
      message: string;
    }> = [];

    const response = await runChatConfirmation({
      pendingId: "pending-brain-1",
      confirmed: true,
      confirmAction: async () => ({
        success: true,
        result: {
          type: "company_brain_executed",
          action: "ingest",
          status: "ready",
          source: { title: "Planning transcript" },
          continuation: {
            pendingId: "pending-brain-1",
            state: "succeeded",
            message: "Saved to company brain: Planning transcript.",
            retryable: false,
          },
        },
      }),
      inFlightConfirmations: new Map<
        string,
        Promise<ChatConfirmActionResponse>
      >(),
      applyPatch: () => {},
      onContinuation: (continuation) =>
        continuations.push({
          state: continuation.state,
          message: continuation.message,
        }),
    });

    expect(response.success).toBe(true);
    expect(response.continuation?.state).toBe("succeeded");
    expect(continuations).toEqual([
      {
        state: "succeeded",
        message: "Saved to company brain: Planning transcript.",
      },
    ]);
  });

  it("resolves a non-retryable canonical failure while preserving its visible message", async () => {
    const patches: Array<{
      confirmationState: string;
      confirmationError?: string;
    }> = [];
    const continuations: string[] = [];

    const response = await runChatConfirmation({
      pendingId: "pending-brain-1",
      confirmed: true,
      confirmAction: async () => ({
        success: true,
        result: {
          type: "company_brain_executed",
          error: "You no longer have permission to update company memory.",
          continuation: {
            pendingId: "pending-brain-1",
            state: "failed",
            message: "You no longer have permission to update company memory.",
            retryable: false,
          },
        },
      }),
      inFlightConfirmations: new Map<
        string,
        Promise<ChatConfirmActionResponse>
      >(),
      applyPatch: (patch) => patches.push(patch),
      onContinuation: (continuation) =>
        continuations.push(continuation.message),
    });

    expect(response.success).toBe(false);
    expect(patches.at(-1)).toMatchObject({
      confirmationState: "cancelled",
      confirmationError:
        "You no longer have permission to update company memory.",
    });
    expect(continuations).toEqual([
      "You no longer have permission to update company memory.",
    ]);
  });

  it("surfaces an expired pending action instead of silently treating approval as cancellation", async () => {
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
          type: "task_cancelled",
          message: "This action has expired. Please try again.",
        },
      }),
      inFlightConfirmations: new Map<
        string,
        Promise<ChatConfirmActionResponse>
      >(),
      applyPatch: (patch) => patches.push(patch),
    });

    expect(response).toEqual({
      success: false,
      error: "This action has expired. Please try again.",
      continuation: {
        pendingId: "pending-1",
        state: "failed",
        message: "This action has expired. Please try again.",
        retryable: true,
      },
      result: {
        type: "task_cancelled",
        message: "This action has expired. Please try again.",
      },
    });
    expect(patches.at(-1)).toEqual({
      confirmationState: "pending",
      confirmationResult: {
        type: "task_cancelled",
        message: "This action has expired. Please try again.",
      },
      confirmationError: "This action has expired. Please try again.",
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
      {
        id: "text-1",
        type: "text_chunk",
        text: "Here's a summary of what changed.",
      },
      {
        id: "text-2",
        type: "text_chunk",
        text: "Want me to go ahead and create it?",
      },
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

describe("getImplementationFollowUpTextChunkIds", () => {
  function buildImplementArtifact(): Artifact {
    return {
      id: "tool-impl",
      type: "implementation_preview",
      status: "complete",
      toolName: "prepareImplementTask",
      data: {
        type: "implementation_preview",
        taskId: "task-1",
        taskKey: "COL-2",
        requiresConfirmation: true,
      },
    };
  }

  it("hides the Implementation ready follow-up while the strip is still open", () => {
    const hidden = getImplementationFollowUpTextChunkIds({
      assistantParts: [
        {
          id: "tool-result-impl",
          type: "tool_result",
          toolCallId: "tool-impl",
          toolName: "prepareImplementTask",
        },
        {
          id: "text-ready",
          type: "text_chunk",
          text: "Implementation ready",
        },
        {
          id: "text-review",
          type: "text_chunk",
          text: "Review the implementation preview above.",
        },
      ],
      artifacts: [buildImplementArtifact()],
    });

    expect(hidden.has("text-ready")).toBe(true);
    expect(hidden.has("text-review")).toBe(true);
  });

  it("does not hide later text after a new tool call", () => {
    const hidden = getImplementationFollowUpTextChunkIds({
      assistantParts: [
        {
          id: "tool-result-impl",
          type: "tool_result",
          toolCallId: "tool-impl",
          toolName: "prepareImplementTask",
        },
        { id: "text-ready", type: "text_chunk", text: "Implementation ready" },
        {
          id: "tool-call-2",
          type: "tool_call",
          toolCallId: "tool-2",
          toolName: "search",
        },
        { id: "text-later", type: "text_chunk", text: "Here is more." },
      ],
      artifacts: [buildImplementArtifact()],
    });

    expect(hidden.has("text-ready")).toBe(true);
    expect(hidden.has("text-later")).toBe(false);
  });
});
