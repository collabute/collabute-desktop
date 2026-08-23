import type { ToolCallInfo, ToolResultInfo } from "@shared/types";
import type {
  Artifact,
  IntegrationRequirementResumeContext,
} from "@renderer/features/chat/components/types";
import { getArtifactType } from "@renderer/features/chat/components/artifacts/types";
import {
  isConnectOrAccessResult,
  shouldCreateArtifactForTool,
  shouldHideArtifact,
} from "@renderer/features/chat/lib/artifact-filter";
import { normalizeConnectPromptResult } from "@renderer/features/chat/lib/connect-prompt-artifacts";
import { mergeCompletedToolResultArtifact } from "@renderer/features/chat/hooks/use-chat-artifacts";

export interface ChatStreamApplyMessage {
  id: string;
  artifacts?: Artifact[];
}

export interface ChatStreamApplyEvent {
  type: string;
  toolCall?: Pick<ToolCallInfo, "id" | "name">;
  toolResult?: Pick<ToolResultInfo, "id" | "name" | "result">;
}

export function toApplyResume(
  current: {
    message: string;
    options?: { providerContext?: IntegrationRequirementResumeContext["providerContext"] };
  } | null
): IntegrationRequirementResumeContext | undefined {
  if (!current) return undefined;
  return {
    message: current.message,
    providerContext: current.options?.providerContext,
  };
}

/**
 * Shared stream apply for home / meeting / task chats.
 * Handles step | tool_call | tool_result. Leave chunk in each hook.
 */
export function applyChatStreamEvent<T extends ChatStreamApplyMessage>(
  messages: T[],
  assistantId: string,
  event: ChatStreamApplyEvent,
  options: { resume?: IntegrationRequirementResumeContext } = {}
): T[] {
  switch (event.type) {
    case "step":
      return messages;
    case "tool_call":
      return applyToolCall(messages, assistantId, event.toolCall);
    case "tool_result":
      return applyToolResult(messages, assistantId, event.toolResult, options.resume);
    default:
      return messages;
  }
}

function applyToolCall<T extends ChatStreamApplyMessage>(
  messages: T[],
  assistantId: string,
  toolCall: ChatStreamApplyEvent["toolCall"]
): T[] {
  if (!toolCall || !shouldCreateArtifactForTool(toolCall.name)) {
    return messages;
  }

  const newArtifact: Artifact = {
    id: toolCall.id,
    type: getArtifactType(toolCall.name),
    status: "loading",
    toolName: toolCall.name,
  };

  return messages.map((msg) => {
    if (msg.id !== assistantId) return msg;
    if (msg.artifacts?.some((artifact) => artifact.id === toolCall.id)) {
      return msg;
    }
    return {
      ...msg,
      artifacts: [...(msg.artifacts || []), newArtifact],
    };
  });
}

function applyToolResult<T extends ChatStreamApplyMessage>(
  messages: T[],
  assistantId: string,
  toolResult: ChatStreamApplyEvent["toolResult"],
  resume?: IntegrationRequirementResumeContext
): T[] {
  if (!toolResult) return messages;

  const assistantMessage = messages.find((msg) => msg.id === assistantId);
  const existingArtifact = assistantMessage?.artifacts?.find(
    (artifact) => artifact.id === toolResult.id
  );
  const toolName = existingArtifact?.toolName ?? toolResult.name;
  const normalizedResult = normalizeConnectPromptResult(toolResult.result, {
    toolName,
    resume,
  });
  const defaultExpanded =
    typeof normalizedResult === "object" &&
    normalizedResult !== null &&
    "openByDefault" in normalizedResult &&
    (normalizedResult as { openByDefault?: boolean }).openByDefault === true;

  if (!existingArtifact) {
    if (
      !toolName ||
      !isConnectOrAccessResult(normalizedResult) ||
      shouldHideArtifact(toolName, normalizedResult)
    ) {
      return messages;
    }

    const connectArtifact: Artifact = {
      id: toolResult.id,
      type: "connect_prompt",
      status: "complete",
      toolName,
      data: normalizedResult as Artifact["data"],
    };

    return messages.map((msg) => {
      if (msg.id !== assistantId) return msg;
      return {
        ...msg,
        artifacts: [...(msg.artifacts || []), connectArtifact],
      };
    });
  }

  if (shouldHideArtifact(existingArtifact.toolName, normalizedResult)) {
    return messages.map((msg) =>
      msg.id === assistantId
        ? {
            ...msg,
            artifacts: msg.artifacts?.filter((artifact) => artifact.id !== toolResult.id),
          }
        : msg
    );
  }

  return messages.map((msg) =>
    msg.id === assistantId
      ? {
          ...msg,
          artifacts: mergeCompletedToolResultArtifact({
            artifacts: msg.artifacts,
            toolResultId: toolResult.id,
            normalizedResult,
            defaultExpanded,
          }),
        }
      : msg
  );
}
