import type { ChatMessage } from "@renderer/features/chat/components/types";

export function applyFollowUpSuggestions(
  messages: ChatMessage[],
  assistantId: string,
  suggestions: string[]
): ChatMessage[] {
  if (suggestions.length === 0) return messages;
  return messages.map((message) =>
    message.id === assistantId
      ? { ...message, followUpSuggestions: suggestions }
      : message
  );
}

export function selectVisibleFollowUpSuggestions({
  messages,
  isLoading,
  hasPendingAction,
}: {
  messages: Array<
    Pick<
      ChatMessage,
      "role" | "isStreaming" | "followUpSuggestions" | "artifacts"
    >
  >;
  isLoading: boolean;
  hasPendingAction: boolean;
}): string[] {
  const hasConnectPrompt = messages.some((message) =>
    message.artifacts?.some(
      (artifact) =>
        artifact.type === "connect_prompt" &&
        artifact.status === "complete" &&
        !(
          artifact.data &&
          typeof artifact.data === "object" &&
          !Array.isArray(artifact.data) &&
          (artifact.data as { skipped?: unknown }).skipped === true
        )
    )
  );
  if (isLoading || hasPendingAction || hasConnectPrompt) {
    return [];
  }

  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!message || message.role !== "assistant" || message.isStreaming) {
      continue;
    }
    return message.followUpSuggestions ?? [];
  }

  return [];
}
