const GENERAL_GREETING_PATTERN =
  /^(?:hi|hii+|hey|heyy+|hello|yo|sup|what'?s up|whats up|good morning|good afternoon|good evening)[!.?\s]*$/i;

const GENERAL_ACK_PATTERN =
  /^(?:thanks|thank you|thx|appreciate it|ok(?:ay)?|sure|sounds good|got it|cool|nice|awesome|great|perfect|bye|goodbye|see ya|cya)[!.?\s]*$/i;

export function getLocalGeneralChatReply(query: string): string | null {
  const trimmedQuery = query.trim();

  if (!trimmedQuery) {
    return null;
  }

  if (GENERAL_ACK_PATTERN.test(trimmedQuery)) {
    if (/thanks|thank you|thx|appreciate it/i.test(trimmedQuery)) {
      return "Anytime. Let me know what you want to tackle next.";
    }

    if (/bye|goodbye|see ya|cya/i.test(trimmedQuery)) {
      return "Talk soon.";
    }

    return "Sounds good.";
  }

  if (!GENERAL_GREETING_PATTERN.test(trimmedQuery)) {
    return null;
  }

  if (/sup|what'?s up|whats up|yo/i.test(trimmedQuery)) {
    return "Not much. I'm ready to help with meetings, tasks, feedback, or product questions.";
  }

  if (/good morning/i.test(trimmedQuery)) {
    return "Good morning. I'm ready to help with meetings, tasks, feedback, or product questions.";
  }

  if (/good afternoon/i.test(trimmedQuery)) {
    return "Good afternoon. I'm ready to help with meetings, tasks, feedback, or product questions.";
  }

  if (/good evening/i.test(trimmedQuery)) {
    return "Good evening. I'm ready to help with meetings, tasks, feedback, or product questions.";
  }

  return "Hey. I'm ready to help with meetings, tasks, feedback, or product questions.";
}
