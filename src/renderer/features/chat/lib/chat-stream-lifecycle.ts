import type { ChatStreamEvent } from "@shared/types";
import type { ChatMessage } from "@renderer/features/chat/components/types";

export type ChatStreamFinalState = "done" | "error" | "interrupted";

export function hasSendableHomeChatContent({
  question,
  attachmentCount,
  pastedTextCount,
}: {
  question: string;
  attachmentCount: number;
  pastedTextCount: number;
}): boolean {
  return Boolean(question.trim() || attachmentCount > 0 || pastedTextCount > 0);
}

export function isEventForActiveChatSession(
  event: ChatStreamEvent,
  activeSessionId: string | null
): boolean {
  return Boolean(
    activeSessionId && event.sessionId && event.sessionId === activeSessionId
  );
}

export function finalizeChatMessages({
  messages,
  assistantId,
  state,
  error,
}: {
  messages: ChatMessage[];
  assistantId: string | null;
  state: ChatStreamFinalState;
  error?: string;
}): ChatMessage[] {
  if (!assistantId) return messages;

  const assistant = messages.find((message) => message.id === assistantId);
  if (!assistant) return messages;

  const completedArtifacts =
    assistant.artifacts?.filter((artifact) => artifact.status !== "loading") ??
    [];
  const shouldRemoveEmptyInterruption =
    state === "interrupted" &&
    !assistant.content.trim() &&
    completedArtifacts.length === 0;

  if (shouldRemoveEmptyInterruption) {
    return messages.filter((message) => message.id !== assistantId);
  }

  return messages.map((message) =>
    message.id === assistantId
      ? {
          ...message,
          isStreaming: false,
          error: state === "error" ? error : undefined,
          artifacts: completedArtifacts,
        }
      : message
  );
}
