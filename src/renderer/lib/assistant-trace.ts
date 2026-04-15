import type { StreamStepInfo } from "../../shared/types";
import { getToolLabel } from "../components/chat/artifacts/types";
import type { Artifact, AssistantMessagePart } from "../components/chat/types";
import { shouldShowToolInTrace } from "./artifact-filter";

export type AssistantTraceStepStatus =
  | "pending"
  | "active"
  | "complete"
  | "error";

export interface AssistantTraceStep {
  id: string;
  key: string;
  label: string;
  source: "system" | "context" | "tool" | "model";
  toolCallId?: string;
  detail?: string;
  status: AssistantTraceStepStatus;
}

interface NormalizeAssistantToolTraceInput {
  traceSteps?: StreamStepInfo[];
  assistantParts?: AssistantMessagePart[];
  artifacts?: Artifact[];
  isStreaming?: boolean;
}

interface StepAccumulator {
  id: string;
  toolCallId: string;
  toolName: string;
  hasCall: boolean;
  hasResult: boolean;
}

const TRACE_STATUS_PRIORITY: Record<AssistantTraceStepStatus, number> = {
  pending: 0,
  active: 1,
  complete: 2,
  error: 3,
};

function getAssistantTraceToolLabelState(
  status: AssistantTraceStepStatus
): "active" | "complete" | "error" {
  return status === "complete"
    ? "complete"
    : status === "error"
      ? "error"
      : "active";
}

function getAssistantTraceStepStatus(
  status: StreamStepInfo["status"]
): AssistantTraceStepStatus {
  return status === "started"
    ? "active"
    : status === "complete"
      ? "complete"
      : "error";
}

function mergeAssistantTraceStep(
  existing: AssistantTraceStep,
  incoming: AssistantTraceStep
): AssistantTraceStep {
  return {
    ...existing,
    key: existing.key === "unknown" ? incoming.key : existing.key,
    label: existing.label || incoming.label,
    toolCallId: existing.toolCallId ?? incoming.toolCallId,
    detail: existing.detail ?? incoming.detail,
    status:
      TRACE_STATUS_PRIORITY[incoming.status] >
      TRACE_STATUS_PRIORITY[existing.status]
        ? incoming.status
        : existing.status,
  };
}

export function normalizeAssistantToolTrace({
  traceSteps,
  assistantParts,
  artifacts,
  isStreaming = false,
}: NormalizeAssistantToolTraceInput): AssistantTraceStep[] {
  const normalizedSteps: AssistantTraceStep[] = [];
  const visibleStepIndexes = new Map<string, number>();

  if (traceSteps?.length) {
    for (const step of traceSteps) {
      if (step.source !== "tool" || !shouldShowToolInTrace(step.key)) {
        continue;
      }

      const dedupeKey = step.toolCallId ?? step.id;
      const normalizedStatus = getAssistantTraceStepStatus(step.status);
      visibleStepIndexes.set(dedupeKey, normalizedSteps.length);
      normalizedSteps.push({
        id: step.id,
        key: step.key,
        label: getToolLabel(
          step.key,
          getAssistantTraceToolLabelState(normalizedStatus)
        ),
        source: step.source,
        toolCallId: step.toolCallId,
        detail: step.detail,
        status: normalizedStatus,
      });
    }
  }

  if (!assistantParts?.length) {
    return normalizedSteps;
  }

  const steps: StepAccumulator[] = [];
  const byToolCallId = new Map<string, StepAccumulator>();

  for (const part of assistantParts) {
    if (part.type !== "tool_call" && part.type !== "tool_result") {
      continue;
    }

    let step = byToolCallId.get(part.toolCallId);
    if (!step) {
      step = {
        id: part.id,
        toolCallId: part.toolCallId,
        toolName: part.toolName,
        hasCall: false,
        hasResult: false,
      };
      byToolCallId.set(part.toolCallId, step);
      steps.push(step);
    }

    if (part.toolName && part.toolName !== "unknown") {
      step.toolName = part.toolName;
    }

    if (part.type === "tool_call") step.hasCall = true;
    if (part.type === "tool_result") step.hasResult = true;
  }

  const artifactsById = new Map(
    (artifacts ?? []).map((artifact) => [artifact.id, artifact])
  );

  const fallbackSteps: AssistantTraceStep[] = steps
    .map((step): AssistantTraceStep => {
      const artifact = artifactsById.get(step.toolCallId);
      const toolName = step.toolName || artifact?.toolName || "unknown";
      const artifactStatus = artifact?.status;

      if (artifactStatus === "error") {
        return {
          id: step.id,
          key: toolName,
          label: getToolLabel(toolName, "error"),
          source: "tool" as const,
          toolCallId: step.toolCallId,
          status: "error" as const,
        };
      }

      if (step.hasResult || artifactStatus === "complete") {
        return {
          id: step.id,
          key: toolName,
          label: getToolLabel(toolName, "complete"),
          source: "tool" as const,
          toolCallId: step.toolCallId,
          status: "complete" as const,
        };
      }

      return {
        id: step.id,
        key: toolName,
        label: getToolLabel(toolName, isStreaming ? "active" : "active"),
        source: "tool" as const,
        toolCallId: step.toolCallId,
        status: isStreaming ? "active" : "pending",
      };
    })
    .filter((step) => shouldShowToolInTrace(step.key));

  for (const step of fallbackSteps) {
    const dedupeKey = step.toolCallId ?? step.id;
    const existingIndex = visibleStepIndexes.get(dedupeKey);

    if (existingIndex !== undefined) {
      normalizedSteps[existingIndex] = mergeAssistantTraceStep(
        normalizedSteps[existingIndex],
        step
      );
      continue;
    }

    visibleStepIndexes.set(dedupeKey, normalizedSteps.length);
    normalizedSteps.push(step);
  }

  return normalizedSteps;
}
