import type {
  HomeChatDisplayPart,
  HomeChatMessage,
  HomeChatSyncMessage,
} from "@shared/types";
import type { ChatMessage } from "@renderer/features/chat/components/types";
import type { PastedTextContext } from "./pasted-text";

export function buildPastedTextDisplayParts(
  pastedTexts?: PastedTextContext[]
): HomeChatDisplayPart[] | undefined {
  if (!pastedTexts?.length) return undefined;

  return pastedTexts.map(({ label, text }) => ({
    type: "pasted_text",
    label,
    text,
  }));
}

function cloneDisplayParts(
  displayParts?: HomeChatDisplayPart[]
): HomeChatDisplayPart[] | undefined {
  if (!displayParts?.length) return undefined;

  return displayParts.map((part) => ({ ...part }));
}

export function buildPersistableHomeChatMessages(
  messages: ChatMessage[],
  pendingAssistantText: Record<string, string>,
  activeAssistantId?: string | null
): HomeChatSyncMessage[] {
  return messages
    .map((message) => {
      if (
        message.role === "assistant" &&
        activeAssistantId &&
        message.id === activeAssistantId &&
        pendingAssistantText[message.id]
      ) {
        return {
          ...message,
          content: `${message.content}${pendingAssistantText[message.id]}`,
          isStreaming: false,
        };
      }
      return message;
    })
    .filter(
      (message) =>
        (message.role === "user" || message.role === "assistant") &&
        message.content.trim().length > 0
    )
    .map((message) => {
      const displayParts =
        message.role === "user"
          ? cloneDisplayParts(message.displayParts)
          : undefined;

      return {
        role: message.role,
        content: message.content.trim(),
        ...(displayParts ? { displayParts } : {}),
      };
    });
}

export function buildLoadedHomeChatMessages(
  messages: HomeChatMessage[]
): ChatMessage[] {
  return messages.map((message) => ({
    id: `${message.role}-${message.id}`,
    role: message.role,
    content: message.content,
    ...(message.displayParts?.length
      ? { displayParts: cloneDisplayParts(message.displayParts) }
      : {}),
    timestamp: new Date(message.createdAt).getTime(),
  }));
}
