import type { StreamStepInfo } from "../../shared/types";
import { getToolLabel } from "../components/chat/artifacts/types";
import type { Artifact, AssistantMessagePart } from "../components/chat/types";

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

export function normalizeAssistantToolTrace({
  traceSteps,
  assistantParts,
  artifacts,
  isStreaming = false,
}: NormalizeAssistantToolTraceInput): AssistantTraceStep[] {
  const normalizedSteps: AssistantTraceStep[] = [];
  const seenStepKeys = new Set<string>();

  if (traceSteps?.length) {
    for (const step of traceSteps) {
      const dedupeKey = step.toolCallId ?? step.id;
      seenStepKeys.add(dedupeKey);
      normalizedSteps.push({
        id: step.id,
        key: step.key,
        label: step.label,
        source: step.source,
        toolCallId: step.toolCallId,
        detail: step.detail,
        status:
          step.status === "started"
            ? "active"
            : step.status === "complete"
              ? "complete"
              : "error",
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

  const fallbackSteps: AssistantTraceStep[] = steps.map((step) => {
    const artifact = artifactsById.get(step.toolCallId);
    const toolName = step.toolName || artifact?.toolName || "unknown";
    const artifactStatus = artifact?.status;

    if (artifactStatus === "error") {
      return {
        id: step.id,
        key: toolName,
        label: getToolLabel(toolName),
        source: "tool" as const,
        toolCallId: step.toolCallId,
        status: "error" as const,
      };
    }

    if (step.hasResult || artifactStatus === "complete") {
      return {
        id: step.id,
        key: toolName,
        label: getToolLabel(toolName),
        source: "tool" as const,
        toolCallId: step.toolCallId,
        status: "complete" as const,
      };
    }

    return {
      id: step.id,
      key: toolName,
      label: getToolLabel(toolName),
      source: "tool" as const,
      toolCallId: step.toolCallId,
      status: isStreaming ? "active" : "pending",
    };
  });

  for (const step of fallbackSteps) {
    const dedupeKey = step.toolCallId ?? step.id;
    if (seenStepKeys.has(dedupeKey)) continue;
    normalizedSteps.push(step);
  }

  return normalizedSteps;
}
