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
  messages: ChatMessage[];
  isLoading: boolean;
  hasPendingAction: boolean;
}): string[] {
  if (isLoading || hasPendingAction) {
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
