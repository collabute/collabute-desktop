/**
 * The quick line Sarah says the moment a request lands, matched to what was
 * asked, and opened the way people do ("Hmm, let me check your calendar.")
 * so it sounds like she heard you, not like a machine confirming. Every line
 * is recorded once and cached, so it plays with no wait.
 *
 * Matching reads English; other languages get the general lines, which are
 * translated.
 */
export type AckTopic =
  | "background"
  | "remember"
  | "calendar"
  | "email"
  | "meetings"
  | "tasks"
  | "lookup"
  | "create"
  | "question"
  | "general";

/** Lines per topic, English. General lines go through the app's translations. */
export const ACK_LINES: Record<Exclude<AckTopic, "general">, string[]> = {
  background: [
    "Mm, okay, I'll get going on that.",
    "Sure, um, I'll start on that now.",
  ],
  remember: ["Mm-hm, got it.", "Okay, noted."],
  calendar: ["Hmm, let me check your calendar.", "Mm, let me look at your schedule."],
  email: ["Hmm, let me look at your email.", "Okay, um, checking your inbox."],
  meetings: [
    "Hmm, let me look through your meetings.",
    "Mm, let me pull up that meeting.",
  ],
  tasks: ["Hmm, let me pull up your tasks.", "Okay, um, checking your tasks."],
  lookup: ["Hmm, let me look that up.", "Mm, let me find that."],
  create: ["Mm, sure, let me set that up.", "Okay, um, let me get that ready."],
  question: ["Hmm, good question.", "Hmm, let me think."],
};

// Order matters: the first topic that matches wins.
const RULES: Array<[Exclude<AckTopic, "general">, RegExp]> = [
  [
    "background",
    /\b(in the background|let me know when|tell me when (it's|its|you're|you are) done|when you're done)\b/,
  ],
  [
    "remember",
    /^(please )?(remember|note that|don't forget|make a note)\b|\bremember (that|this)\b/,
  ],
  [
    "meetings",
    /\b(last meeting|meeting notes?|transcripts?|recap|what did (we|they|he|she) (decide|say|agree)|action items?|decisions?)\b/,
  ],
  [
    "calendar",
    /\b(calendar|schedule|am i free|free (time|slot)|availability|what('s| is) (on )?(my )?(day|week))\b|\bmeetings?\b.*\b(today|tonight|tomorrow|this week|next week|\w+day)\b/,
  ],
  ["email", /\b(e-?mails?|inbox|gmail|unread|mail)\b/],
  [
    "tasks",
    /\b(tasks?|to-?dos?|linear|jira|issues?|tickets?|backlog|overdue)\b/,
  ],
  [
    "create",
    /^(please )?(create|make|add|book|send|draft|write|set up|remind|schedule|reply|move|cancel|invite)\b/,
  ],
  [
    "lookup",
    /\b(look (it |that )?up|search|google|news|latest|price|weather|who is|what is|how much|find out|what time)\b/,
  ],
  [
    "question",
    /^(what|how|why|when|where|who|which|is|are|can|could|should|do|does|did)\b|\?$/,
  ],
];

export function ackTopic(transcript: string): AckTopic {
  const text = transcript
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
  if (!text || !/[a-z]/.test(text)) return "general";
  for (const [topic, pattern] of RULES) {
    if (pattern.test(text)) return topic;
  }
  return "general";
}

/** Every line that may be cached, English topics first. */
export function allAckLines(general: string[]): string[] {
  return [...Object.values(ACK_LINES).flat(), ...general];
}
