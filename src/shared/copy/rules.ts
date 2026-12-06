/**
 * Mechanical copy rules for user-facing English strings (docs/copy-guide.md
 * keeps the judgment calls). Tests run these over every translation source
 * string and the feature-intro catalog, so a violation fails CI instead of
 * relying on someone reading the guide.
 */

/** Hype words: they say nothing a reader can check. */
export const HYPE_WORDS = [
  "revolutionary",
  "game-changing",
  "seamless",
  "seamlessly",
  "effortless",
  "effortlessly",
  "supercharge",
  "unleash",
  "powerful",
  "magical",
  "10x",
  "cutting-edge",
  "best-in-class",
  "next-generation",
  "next-level",
  "leverage",
  "synergy",
  "simply",
  "reimagine",
  "robust",
  "empowers",
  "game changer",
] as const;

/**
 * Extra words banned in launch copy (feature intros) only. "Unlock" is fine
 * elsewhere when something really unlocks ("You unlocked a free month").
 */
export const LAUNCH_HYPE_WORDS = [
  ...HYPE_WORDS,
  "unlock",
  "delight",
  "designed to",
  "introducing a new way",
] as const;

const EMOJI = /\p{Extended_Pictographic}/u;

function findWords(text: string, words: readonly string[]): string[] {
  const lower = text.toLowerCase();
  return words.filter((word) =>
    new RegExp(
      `(^|[^a-z0-9-])${word.replace(/[-]/g, "\\-")}([^a-z0-9-]|$)`
    ).test(lower)
  );
}

/** Problems with one user-facing English string; empty when it passes. */
export function copyProblems(
  text: string,
  words: readonly string[] = HYPE_WORDS
): string[] {
  const problems: string[] = [];
  if (text.includes("!")) problems.push("exclamation mark");
  if (EMOJI.test(text.replace(/[⌘⌥⇧⌃↩]|\uFE0E/gu, ""))) problems.push("emoji");
  for (const word of findWords(text, words))
    problems.push(`hype word "${word}"`);
  return problems;
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}
