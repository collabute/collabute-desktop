import type { ToolCallInfo, ToolResultInfo } from "@shared/types";
import type { ChatArtifactStreamUpdate } from "@shared/types/artifacts";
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
import {
  applyArtifactStreamUpdate,
  GENERATED_FILE_TOOL,
  generatedFileDataFromToolCall,
  mergeGeneratedFileResult,
} from "@renderer/features/chat/lib/generated-file-artifacts";
import { isMacAgentJobTool } from "@renderer/features/chat/lib/mac-agent-job";

export interface ChatStreamApplyMessage {
  id: string;
  artifacts?: Artifact[];
}

export interface ChatStreamApplyEvent {
  type: string;
  toolCall?: Pick<ToolCallInfo, "id" | "name"> &
    Partial<Pick<ToolCallInfo, "arguments">>;
  toolResult?: Pick<ToolResultInfo, "id" | "name" | "result">;
  artifact?: ChatArtifactStreamUpdate;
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
 * Handles step | tool_call | tool_result | artifact. Leave chunk in each hook.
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
    case "artifact":
      return event.artifact
        ? applyArtifactStreamUpdate(messages, assistantId, event.artifact)
        : messages;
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

  const seed =
    toolCall.name === GENERATED_FILE_TOOL
      ? generatedFileDataFromToolCall(toolCall.id, toolCall.arguments)
      : isMacAgentJobTool(toolCall.name)
        ? macAgentJobSeed(toolCall.arguments)
        : undefined;
  const newArtifact: Artifact = {
    id: toolCall.id,
    type: getArtifactType(toolCall.name),
    status: "loading",
    toolName: toolCall.name,
    ...(seed ? { data: seed } : {}),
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

/** A Mac job card keeps the title the agent gave it, for when the job is gone. */
function macAgentJobSeed(
  args: Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  const title = typeof args?.title === "string" ? args.title.trim() : "";
  return title ? { title } : undefined;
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

  // The file card keeps its streamed source; the summary adds the final state.
  if (existingArtifact?.type === "generated_file") {
    return messages.map((msg) =>
      msg.id === assistantId
        ? {
            ...msg,
            artifacts: msg.artifacts?.map((artifact) =>
              artifact.id === toolResult.id
                ? mergeGeneratedFileResult(artifact, toolResult.result)
                : artifact
            ),
          }
        : msg
    );
  }
  const toolName = existingArtifact?.toolName ?? toolResult.name;
  const normalizedConnectResult = normalizeConnectPromptResult(
    toolResult.result,
    { toolName, resume }
  );
  // A Mac job card keeps its seeded title under the start result.
  const normalizedResult =
    isMacAgentJobTool(toolName) &&
    existingArtifact?.data &&
    typeof existingArtifact.data === "object" &&
    !Array.isArray(existingArtifact.data)
      ? { ...existingArtifact.data, ...normalizedConnectResult }
      : normalizedConnectResult;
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
