import { describe, expect, it } from "bun:test";
import type { StreamStepInfo } from "@shared/types";
import type { AssistantMessagePart } from "@renderer/features/chat/components/types";
import { DEFAULT_STATUS_LABEL, selectChatStatus } from "./chat-status";

function buildStep(overrides: Partial<StreamStepInfo>): StreamStepInfo {
  return {
    id: "step-1",
    key: "prepareCreateTask",
    label: "Preparing a new task",
    status: "started",
    source: "tool",
    ...overrides,
  };
}

function buildToolCall(
  overrides: Partial<Extract<AssistantMessagePart, { type: "tool_call" }>>
): AssistantMessagePart {
  return {
    id: "part-call-1",
    type: "tool_call",
    toolCallId: "tool-1",
    toolName: "prepareCreateTask",
    ...overrides,
  };
}

function buildToolResult(
  overrides: Partial<Extract<AssistantMessagePart, { type: "tool_result" }>>
): AssistantMessagePart {
  return {
    id: "part-result-1",
    type: "tool_result",
    toolCallId: "tool-1",
    toolName: "prepareCreateTask",
    ...overrides,
  };
}

describe("selectChatStatus", () => {
  it("returns null when not streaming and nothing is in flight", () => {
    expect(selectChatStatus({ isStreaming: false })).toBeNull();
    expect(selectChatStatus({})).toBeNull();
  });

  it("falls back to the default label while streaming with no steps", () => {
    expect(selectChatStatus({ isStreaming: true })).toEqual({
      key: "default",
      label: DEFAULT_STATUS_LABEL,
    });
  });

  it("surfaces an in-flight tool with its active label", () => {
    const status = selectChatStatus({
      traceSteps: [buildStep({ toolCallId: "tool-1" })],
      isStreaming: true,
    });

    expect(status).toEqual({
      key: "tool:prepareCreateTask",
      label: "Preparing a new task",
    });
  });

  it("prefers an in-flight tool over an active system step", () => {
    const status = selectChatStatus({
      traceSteps: [
        buildStep({ id: "sys", source: "system", key: "load_history" }),
        buildStep({ id: "tool", toolCallId: "tool-1" }),
      ],
      isStreaming: true,
    });

    expect(status?.key).toBe("tool:prepareCreateTask");
  });

  it("falls back to the latest active system step once tools complete", () => {
    const status = selectChatStatus({
      traceSteps: [
        buildStep({ id: "tool-start", toolCallId: "tool-1" }),
        buildStep({
          id: "tool-end",
          toolCallId: "tool-1",
          status: "complete",
        }),
        buildStep({ id: "sys", source: "system", key: "load_history" }),
      ],
      isStreaming: true,
    });

    expect(status).toEqual({
      key: "system:load_history",
      label: "Getting up to speed",
    });
  });

  it("skips intentionally suppressed system steps", () => {
    const status = selectChatStatus({
      traceSteps: [
        buildStep({ id: "scope", source: "context", key: "load_scope" }),
        buildStep({ id: "answer", source: "model", key: "generate_answer" }),
      ],
      isStreaming: true,
    });

    expect(status).toEqual({
      key: "default",
      label: DEFAULT_STATUS_LABEL,
    });
  });

  it("uses the default label for unknown system step keys", () => {
    const status = selectChatStatus({
      traceSteps: [
        buildStep({ id: "novel", source: "system", key: "novel_future_step" }),
      ],
      isStreaming: true,
    });

    expect(status).toEqual({
      key: "system:novel_future_step",
      label: DEFAULT_STATUS_LABEL,
    });
  });

  it("surfaces the most recently started tool among several in flight", () => {
    const status = selectChatStatus({
      traceSteps: [
        buildStep({ id: "first", toolCallId: "tool-1" }),
        buildStep({
          id: "second",
          toolCallId: "tool-2",
          key: "getRecentMeetings",
        }),
      ],
      isStreaming: true,
    });

    expect(status?.key).toBe("tool:getRecentMeetings");
  });

  it("treats a tool_result assistant part as ending the tool phase", () => {
    const status = selectChatStatus({
      traceSteps: [buildStep({ toolCallId: "tool-1" })],
      assistantParts: [
        buildToolCall({ toolCallId: "tool-1" }),
        buildToolResult({ toolCallId: "tool-1" }),
      ],
      isStreaming: true,
    });

    expect(status).toEqual({
      key: "default",
      label: DEFAULT_STATUS_LABEL,
    });
  });

  it("derives an active tool from assistant parts alone", () => {
    const status = selectChatStatus({
      assistantParts: [buildToolCall({ toolCallId: "tool-1" })],
      isStreaming: true,
    });

    expect(status).toEqual({
      key: "tool:prepareCreateTask",
      label: "Preparing a new task",
    });
  });

  it("returns null after the turn ends even if a tool never reported a result", () => {
    const status = selectChatStatus({
      traceSteps: [
        buildStep({
          id: "tool-end",
          toolCallId: "tool-1",
          status: "complete",
        }),
      ],
      isStreaming: false,
    });

    expect(status).toBeNull();
  });
});
