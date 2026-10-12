import { t } from "@renderer/lib/i18n";
export interface ReasoningMessage {
  id: string;
  reasoning?: string;
  reasoningStartedAt?: number;
  reasoningUpdatedAt?: number;
}

/** Appends a thinking delta to the assistant message and stamps its timing. */
export function appendAssistantReasoning<T extends ReasoningMessage>(
  messages: T[],
  assistantId: string,
  text: string,
  now: number
): T[] {
  if (!text) return messages;
  return messages.map((msg) => {
    if (msg.id !== assistantId) return msg;
    return {
      ...msg,
      reasoning: `${msg.reasoning ?? ""}${text}`,
      reasoningStartedAt: msg.reasoningStartedAt ?? now,
      reasoningUpdatedAt: now,
    };
  });
}

export function formatThoughtDuration(durationMs: number): string {
  const totalSeconds = Math.round(durationMs / 1000);
  if (totalSeconds < 1) return t("Thought for a moment");
  if (totalSeconds < 60)
    return t("Thought for {seconds}s", { seconds: totalSeconds });
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds === 0
    ? t("Thought for {minutes}m", { minutes })
    : t("Thought for {minutes}m {seconds}s", { minutes, seconds });
}
