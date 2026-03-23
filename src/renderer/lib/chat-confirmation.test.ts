import { describe, expect, it } from "bun:test";
import type { Artifact, ChatMessage } from "../components/chat/types";
import {
  assertConfirmActionSucceeded,
  getNextConfirmationState,
  patchArtifactsByPendingId,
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
