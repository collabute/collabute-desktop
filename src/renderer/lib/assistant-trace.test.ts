import { describe, expect, it } from "bun:test";
import type { StreamStepInfo } from "../../shared/types";
import type { Artifact, AssistantMessagePart } from "../components/chat/types";
import { normalizeAssistantToolTrace } from "./assistant-trace";
import { shouldShowToolInTrace } from "./artifact-filter";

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

function buildArtifact(overrides: Partial<Artifact>): Artifact {
  return {
    id: "tool-1",
    type: "task_preview",
    status: "loading",
    toolName: "prepareCreateTask",
    ...overrides,
  };
}

function buildAssistantPart(
  overrides: Partial<AssistantMessagePart>
): AssistantMessagePart {
  return {
    id: "part-1",
    type: "tool_call",
    toolCallId: "tool-1",
    toolName: "prepareCreateTask",
    ...overrides,
  } as AssistantMessagePart;
}

describe("normalizeAssistantToolTrace", () => {
  it("hides internal system, context, and model steps", () => {
    const steps = normalizeAssistantToolTrace({
      traceSteps: [
        buildStep({ id: "system", source: "system", key: "loadHistory" }),
        buildStep({ id: "context", source: "context", key: "loadScope" }),
        buildStep({ id: "model", source: "model", key: "generateAnswer" }),
      ],
    });

    expect(steps).toEqual([]);
  });

  it("maps tool step statuses into user-facing statuses", () => {
    const steps = normalizeAssistantToolTrace({
      traceSteps: [
        buildStep({ id: "active", status: "started" }),
        buildStep({ id: "complete", status: "complete", toolCallId: "tool-2" }),
        buildStep({ id: "error", status: "error", toolCallId: "tool-3" }),
      ],
    });

    expect(steps.map((step) => step.status)).toEqual([
      "active",
      "complete",
      "error",
    ]);
  });

  it("hides background-only tools from the visible trace", () => {
    expect(shouldShowToolInTrace("fetchWorkspaceContext")).toBe(false);

    const steps = normalizeAssistantToolTrace({
      traceSteps: [
        buildStep({
          key: "fetchWorkspaceContext",
          label: "Loading workspace context",
          toolCallId: "tool-bg",
        }),
      ],
      assistantParts: [
        buildAssistantPart({
          toolCallId: "tool-bg",
          toolName: "fetchWorkspaceContext",
        }),
      ],
    });

    expect(steps).toEqual([]);
  });

  it("reconstructs visible tool rows from assistant parts and artifacts", () => {
    const steps = normalizeAssistantToolTrace({
      assistantParts: [
        buildAssistantPart({
          id: "call-1",
          type: "tool_call",
          toolCallId: "tool-1",
        }),
        buildAssistantPart({
          id: "result-1",
          type: "tool_result",
          toolCallId: "tool-1",
        }),
      ],
      artifacts: [buildArtifact({ id: "tool-1", status: "complete" })],
    });

    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({
      key: "prepareCreateTask",
      label: "Prepared a new task",
      source: "tool",
      status: "complete",
      toolCallId: "tool-1",
    });
  });

  it("uses client-side label over raw backend label for known tools", () => {
    const steps = normalizeAssistantToolTrace({
      traceSteps: [
        buildStep({
          id: "step-1",
          key: "prepareBulkCreateTasks",
          label: "Running prepareBulkCreateTasks",
          toolCallId: "tool-1",
          status: "started",
        }),
      ],
    });

    expect(steps).toHaveLength(1);
    expect(steps[0].label).toBe("Preparing your tasks");
  });

  it("uses completion phrasing once a tool has finished", () => {
    const steps = normalizeAssistantToolTrace({
      traceSteps: [
        buildStep({
          id: "step-1",
          key: "getUpcomingEvents",
          label: "Checking your calendar",
          toolCallId: "tool-1",
          status: "complete",
        }),
      ],
    });

    expect(steps).toHaveLength(1);
    expect(steps[0].label).toBe("Checked your calendar");
  });

  it("humanizes unknown tool names into natural active phrases", () => {
    const steps = normalizeAssistantToolTrace({
      traceSteps: [
        buildStep({
          id: "step-1",
          key: "prepareArchiveProject",
          label: "Running prepareArchiveProject",
          toolCallId: "tool-1",
          status: "started",
        }),
      ],
    });

    expect(steps).toHaveLength(1);
    expect(steps[0].label).toBe("Preparing archive project");
  });

  it("deduplicates by toolCallId and upgrades status from tool results", () => {
    const steps = normalizeAssistantToolTrace({
      traceSteps: [
        buildStep({
          id: "step-1",
          key: "prepareCreateTask",
          toolCallId: "tool-1",
          status: "started",
        }),
      ],
      assistantParts: [
        buildAssistantPart({
          id: "call-1",
          type: "tool_call",
          toolCallId: "tool-1",
        }),
        buildAssistantPart({
          id: "result-1",
          type: "tool_result",
          toolCallId: "tool-1",
        }),
      ],
      artifacts: [buildArtifact({ id: "tool-1", status: "complete" })],
      isStreaming: true,
    });

    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({
      id: "step-1",
      key: "prepareCreateTask",
      status: "complete",
      toolCallId: "tool-1",
    });
  });
});
