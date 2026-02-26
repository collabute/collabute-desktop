import type { Artifact, AssistantMessagePart } from "../components/chat/types";

export type AssistantTraceStepStatus =
  | "pending"
  | "active"
  | "complete"
  | "error";

export interface AssistantTraceStep {
  id: string;
  toolCallId: string;
  toolName: string;
  status: AssistantTraceStepStatus;
}

interface NormalizeAssistantToolTraceInput {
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
  assistantParts,
  artifacts,
  isStreaming = false,
}: NormalizeAssistantToolTraceInput): AssistantTraceStep[] {
  if (!assistantParts?.length) return [];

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

  const artifactsById = new Map((artifacts ?? []).map((artifact) => [artifact.id, artifact]));

  return steps.map((step) => {
    const artifact = artifactsById.get(step.toolCallId);
    const toolName = step.toolName || artifact?.toolName || "unknown";
    const artifactStatus = artifact?.status;

    if (artifactStatus === "error") {
      return { id: step.id, toolCallId: step.toolCallId, toolName, status: "error" };
    }

    if (step.hasResult || artifactStatus === "complete") {
      return { id: step.id, toolCallId: step.toolCallId, toolName, status: "complete" };
    }

    return {
      id: step.id,
      toolCallId: step.toolCallId,
      toolName,
      status: isStreaming ? "active" : "pending",
    };
  });
}
