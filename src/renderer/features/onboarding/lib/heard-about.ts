/**
 * "How did you hear about us?" on the profile step. Optional, and only sent
 * to analytics, never to the backend. Values are stable English strings so
 * PostHog breakdowns don't split by app language; only labels are translated.
 */
export const HEARD_ABOUT_OPTIONS = [
  "ChatGPT",
  "Claude",
  "Perplexity",
  "Google search",
  "Reddit",
  "YouTube",
  "X / Twitter",
  "Product Hunt",
  "Hacker News",
  "Friend or colleague",
  "Other",
] as const;

export type HeardAboutSource = (typeof HEARD_ABOUT_OPTIONS)[number];

export const HEARD_ABOUT_OTHER_MAX = 100;

export interface HeardAboutAnswer {
  source: HeardAboutSource;
  source_other?: string;
}

/**
 * The answer to send, or null when the question was skipped. "Other" keeps
 * its free text only when something was typed.
 */
export function buildHeardAboutAnswer(
  selected: string,
  otherText: string
): HeardAboutAnswer | null {
  const source = HEARD_ABOUT_OPTIONS.find((option) => option === selected);
  if (!source) return null;
  if (source !== "Other") return { source };
  const other = otherText.trim().slice(0, HEARD_ABOUT_OTHER_MAX);
  return other ? { source, source_other: other } : { source };
}

/** Event properties, with `$set` so the source lands on the PostHog person. */
export function heardAboutEventProperties(
  answer: HeardAboutAnswer
): Record<string, unknown> {
  return {
    ...answer,
    $set: { heard_about: answer.source },
  };
}
