export interface NotesHistoryMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
  error?: string;
}

export interface QaHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

interface FinishedExchange {
  user: string;
  assistant: string;
}

function finishedLocalExchanges(
  local: NotesHistoryMessage[]
): FinishedExchange[] | null {
  const exchanges: FinishedExchange[] = [];

  for (let index = 0; index < local.length; index += 1) {
    const message = local[index];
    if (!message?.id.startsWith("user-")) continue;

    const assistant = local[index + 1];
    if (!assistant?.id.startsWith("assistant-")) return null;
    if (assistant.isStreaming || assistant.error) return null;

    exchanges.push({ user: message.content, assistant: assistant.content });
  }

  return exchanges;
}

function apiIncludesExchanges(
  apiMessages: QaHistoryMessage[],
  exchanges: FinishedExchange[]
): boolean {
  let cursor = 0;

  for (const exchange of exchanges) {
    const userIndex = apiMessages.findIndex(
      (message, index) =>
        index >= cursor &&
        message.role === "user" &&
        message.content === exchange.user
    );
    if (userIndex < 0) return false;

    const assistantIndex = apiMessages.findIndex(
      (message, index) =>
        index > userIndex &&
        message.role === "assistant" &&
        message.content === exchange.assistant
    );
    if (assistantIndex < 0) return false;

    cursor = assistantIndex + 1;
  }

  return true;
}

/** Keep a local send until the QA list contains that finished exchange. */
export function keepsLocalHistory(
  local: NotesHistoryMessage[],
  apiMessages: QaHistoryMessage[]
): boolean {
  if (local.some((message) => message.isStreaming || message.error))
    return true;

  const exchanges = finishedLocalExchanges(local);
  if (exchanges === null) return true;
  if (exchanges.length === 0) return false;

  return !apiIncludesExchanges(apiMessages, exchanges);
}
