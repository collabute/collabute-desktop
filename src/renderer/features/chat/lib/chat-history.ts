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

const UNFINISHED_SNIPPET_LENGTH = 80;

/**
 * The server stores a question as soon as its turn starts. When the user stops
 * the reply, or it fails, nothing answers it, and the model would read it
 * together with the next message as one request. The note marks where the
 * unanswered question ends. The quoted question keeps each note distinct,
 * since the server skips history entries it has already stored.
 */
function unfinishedReplyNote(question: string): ChatHistoryMessage {
  const snippet =
    question.length > UNFINISHED_SNIPPET_LENGTH
      ? `${question.slice(0, UNFINISHED_SNIPPET_LENGTH)}…`
      : question;
  return {
    role: "assistant",
    content: `[The reply to "${snippet}" did not finish.]`,
  };
}

export function buildChatRequestHistory(
  messages: ChatMessage[],
  limit = DEFAULT_HISTORY_LIMIT
): ChatHistoryMessage[] {
  const history = messages
    .filter((message) => !message.isStreaming && !message.error)
    .map<ChatHistoryMessage | null>((message) => {
      const content = trimHistoryContent(message.content);
      if (!content) return null;
      return {
        role: message.role,
        content,
      };
    })
    .filter((message): message is ChatHistoryMessage => message !== null);

  return history
    .flatMap((message, index) => {
      const next = history[index + 1];
      return message.role === "user" && next?.role !== "assistant"
        ? [message, unfinishedReplyNote(message.content)]
        : [message];
    })
    .slice(-limit);
}
