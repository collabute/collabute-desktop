export type ConversationContextMap = Record<string, string | null>;

export const getConversationContextKey = (
  meetingId: string | null,
  scheduleId: string | null = null
): string => {
  if (meetingId) return `meeting:${meetingId}`;
  if (scheduleId) return `schedule:${scheduleId}`;
  return "home";
};

export const getConversationIdForContext = (
  map: ConversationContextMap,
  contextKey: string
): string | null => map[contextKey] ?? null;

export const updateConversationIdFromEvent = (
  map: ConversationContextMap,
  contextKey: string,
  eventContent?: string
): ConversationContextMap => {
  if (!eventContent || !eventContent.startsWith("conv_")) {
    return map;
  }

  return {
    ...map,
    [contextKey]: eventContent,
  };
};

export const clearConversationContext = (
  map: ConversationContextMap,
  contextKey: string
): ConversationContextMap => ({
  ...map,
  [contextKey]: null,
});

export const resetConversationContext = (): ConversationContextMap => ({
  home: null,
});
