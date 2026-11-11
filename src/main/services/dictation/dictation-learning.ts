import {
  DICTATION_DICTIONARY_LIMIT,
  DICTATION_REPLACEMENT_FROM_CHARS,
  DICTATION_REPLACEMENT_TO_CHARS,
  type DictationReplacement,
} from "../../../shared/dictation-dictionary";

/** A pasted word the user fixed: what dictation wrote, and what they wanted. */
export interface DictationCorrection {
  heard: string;
  corrected: string;
}

/** A name runs to a few words at most ("Mary Ann", "collab ute"). */
const MAX_WORDS = 3;
const MIN_LETTERS = 3;
/**
 * Letters, marks and digits, plus what can sit inside a name ("O'Neil",
 * "Node.js") and the Persian zero-width non-joiner ("می‌خواهم").
 */
const WORD_CHAR = /[\p{L}\p{M}\p{N}_'’.\-&+\u200c]/u;
const FORM =
  /^[\p{L}\p{M}\p{N}_'’.\-&+\u200c]+(?: [\p{L}\p{M}\p{N}_'’.\-&+\u200c]+)*$/u;
/** Punctuation around the word ("Behrouz." at a sentence end) isn't part of it. */
const EDGE_PUNCTUATION = /^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu;

const isWordChar = (char: string | undefined) =>
  char !== undefined && WORD_CHAR.test(char);

/** Levenshtein distance over code points. */
export function editDistance(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  let previous = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= right.length; j += 1) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1)
      );
    }
    previous = current;
  }
  return previous[right.length];
}

/** Lower case, without the spaces between the words of a name. */
const compact = (value: string) => value.toLocaleLowerCase().replace(/ /g, "");

/**
 * The spelling fix the user made to a word they just dictated, or null.
 * `before` is the field right after the paste, `after` a later, settled
 * value. Only one changed place counts, inside the pasted text, turning a
 * short word or name into a close spelling of it. Deleting words, typing new
 * ones, rewriting a sentence and only changing case are not fixes to learn.
 */
export function findDictationCorrection(
  pasted: string,
  before: string,
  after: string
): DictationCorrection | null {
  if (!pasted.trim() || before === after) return null;
  let start = 0;
  const shortest = Math.min(before.length, after.length);
  while (start < shortest && before[start] === after[start]) start += 1;
  let tail = 0;
  while (
    tail < shortest - start &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  ) {
    tail += 1;
  }
  // Widen the change to whole words on both sides.
  while (start > 0 && isWordChar(before[start - 1])) start -= 1;
  let endBefore = before.length - tail;
  let endAfter = after.length - tail;
  while (endBefore < before.length && isWordChar(before[endBefore])) {
    endBefore += 1;
    endAfter += 1;
  }

  let inside = false;
  for (
    let at = before.indexOf(pasted);
    at >= 0 && !inside;
    at = before.indexOf(pasted, at + 1)
  ) {
    inside = at <= start && endBefore <= at + pasted.length;
  }
  if (!inside) return null;

  const heard = before.slice(start, endBefore).replace(EDGE_PUNCTUATION, "");
  const corrected = after.slice(start, endAfter).replace(EDGE_PUNCTUATION, "");
  if (!isLearnableForm(heard) || !isLearnableForm(corrected)) return null;
  // "then" for "than" is grammar; names, brands and long terms are vocabulary.
  if (!/[^a-z ]/u.test(corrected) && compact(corrected).length < 6) return null;
  if (heard.toLocaleLowerCase() === corrected.toLocaleLowerCase()) return null;
  const a = compact(heard);
  const b = compact(corrected);
  // Cut short (still being typed over) is not a fix.
  if (a !== b && a.startsWith(b)) return null;
  const allowed = Math.max(1, Math.floor(Math.max(a.length, b.length) / 4));
  if (editDistance(a, b) > allowed) return null;
  return { heard, corrected };
}

function isLearnableForm(value: string): boolean {
  if (!FORM.test(value) || value.split(" ").length > MAX_WORDS) return false;
  return (value.match(/[\p{L}\p{M}]/gu)?.length ?? 0) >= MIN_LETTERS;
}

/**
 * The dictionary with the fix added, or null when there's nothing to add or
 * no room. A fix to a word already in it (as either form) updates that
 * entry; `previous` is what undo puts back.
 */
export function learnDictationCorrection(
  entries: readonly DictationReplacement[],
  correction: DictationCorrection,
  id: string
): {
  entries: DictationReplacement[];
  entry: DictationReplacement;
  previous?: DictationReplacement;
} | null {
  const from = correction.heard.slice(0, DICTATION_REPLACEMENT_FROM_CHARS);
  const to = correction.corrected.slice(0, DICTATION_REPLACEMENT_TO_CHARS);
  const key = from.toLocaleLowerCase();
  const existing = entries.find(
    (entry) =>
      entry.from.toLocaleLowerCase() === key ||
      entry.to.toLocaleLowerCase() === key
  );
  if (existing) {
    if (existing.to === to) return null;
    const entry = { ...existing, to, learned: true };
    return {
      entries: entries.map((item) => (item === existing ? entry : item)),
      entry,
      previous: existing,
    };
  }
  if (entries.length >= DICTATION_DICTIONARY_LIMIT) return null;
  const entry = { id, from, to, learned: true };
  return { entries: [entry, ...entries], entry };
}

/** Takes a learned fix back out, leaving anything changed since alone. */
export function undoLearnedCorrection(
  entries: readonly DictationReplacement[],
  learned: { entry: DictationReplacement; previous?: DictationReplacement }
): DictationReplacement[] | null {
  const current = entries.find((entry) => entry.id === learned.entry.id);
  if (!current || current.to !== learned.entry.to) return null;
  return learned.previous
    ? entries.map((entry) => (entry === current ? learned.previous! : entry))
    : entries.filter((entry) => entry !== current);
}
