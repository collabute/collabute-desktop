import type { ChatMessage } from "@renderer/features/chat/components/types";
import type { ChatHistoryMessage } from "@shared/types";

const DEFAULT_HISTORY_LIMIT = 20;
const MAX_HISTORY_MESSAGE_LENGTH = 4000;
const HISTORY_TRUNCATION_SUFFIX = "...";

const trimHistoryContent = (content: string): string => {
  const trimmed = content.trim();
  if (trimmed.length <= MAX_HISTORY_MESSAGE_LENGTH) return trimmed;
  return `${trimmed.slice(0, MAX_HISTORY_MESSAGE_LENGTH - HISTORY_TRUNCATION_SUFFIX.length)}${HISTORY_TRUNCATION_SUFFIX}`;
};

export function buildChatRequestHistory(
  messages: ChatMessage[],
  limit = DEFAULT_HISTORY_LIMIT
): ChatHistoryMessage[] {
  return messages
    .filter((message) => !message.isStreaming && !message.error)
    .map<ChatHistoryMessage | null>((message) => {
      const content = trimHistoryContent(message.content);
      if (!content) return null;
      return {
        role: message.role,
        content,
      };
    })
    .filter((message): message is ChatHistoryMessage => message !== null)
    .slice(-limit);
}
