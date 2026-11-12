import type { DictationHistoryEntry } from "../../../shared/dictation-history";
import type { DictationReplacement } from "../../../shared/dictation-dictionary";
import { countDictationWords } from "../../../shared/dictation-stats";
import type { FlowCategory } from "../../../shared/flow-insights";
import type { VoiceProfileRequest } from "../../../shared/flow-voice-profile";

/** Gateway limits (VoiceProfileRequestSchema). */
const MAX_PHRASES = 30;
const MAX_CORRECTIONS = 10;
const MAX_LANGUAGES = 5;
const PHRASE_MAX_CHARS = 60;
const CORRECTION_MAX_CHARS = 40;
/** A phrase is only sent when it shows up in this many separate dictations. */
const PHRASE_MIN_TAKES = 3;

/** Letters only (plus apostrophes, hyphens and the Persian ZWNJ): numbers, emails and links never become phrases. */
const WORD = /^[\p{L}\p{M}'’\u200c-]+$/u;
const EDGE_PUNCTUATION = /^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu;
/** Phrases never run across these. */
const CLAUSE_BREAK = /[.!?؟。,،;؛:\n()"“”«»]+/u;

const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "but", "of", "to", "in", "on", "at", "for", "with", "is", "are",
  "was", "were", "be", "been", "it", "its", "it's", "this", "that", "i", "i'm", "you", "we", "he",
  "she", "they", "my", "your", "our", "so", "as", "by", "from", "if", "do", "not", "have", "has",
  "can", "will", "just", "me", "them", "there", "what", "about",
  "و", "در", "به", "از", "که", "این", "را", "با", "است", "برای", "آن", "یک", "تا", "هم", "من",
  "في", "من", "على", "إلى", "أن", "هذا", "التي", "الذي", "مع", "عن", "ما", "لا", "هذه",
]);

const FILLER_WORDS = new Set([
  "um", "umm", "uh", "uhh", "uhm", "er", "erm", "ah", "hmm", "basically", "literally",
  "اِم", "اوم", "خب", "امم", "اه",
]);
const FILLER_PAIRS = new Set(["you know", "i mean", "kind of", "sort of"]);

function codePoints(value: string): number {
  return [...value].length;
}

function tokens(clause: string): (string | null)[] {
  return clause
    .split(/\s+/u)
    .filter(Boolean)
    .map((raw) => {
      const word = raw.replace(EDGE_PUNCTUATION, "").toLocaleLowerCase();
      return word && WORD.test(word) ? word : null;
    });
}

/** 2-4 word phrases said in at least three dictations, most frequent first, minus fragments of a longer one. */
function topPhrases(texts: readonly string[]): VoiceProfileRequest["topPhrases"] {
  const counts = new Map<string, { count: number; takes: number }>();
  for (const text of texts) {
    const seen = new Set<string>();
    for (const clause of text.split(CLAUSE_BREAK)) {
      const words = tokens(clause);
      for (let start = 0; start < words.length; start += 1) {
        for (let size = 2; size <= 4 && start + size <= words.length; size += 1) {
          const run = words.slice(start, start + size);
          if (run.some((word) => word === null)) break;
          if (run.every((word) => STOPWORDS.has(word as string))) continue;
          const phrase = run.join(" ");
          if (codePoints(phrase) > PHRASE_MAX_CHARS) break;
          const entry = counts.get(phrase) ?? { count: 0, takes: 0 };
          entry.count += 1;
          if (!seen.has(phrase)) {
            seen.add(phrase);
            entry.takes += 1;
          }
          counts.set(phrase, entry);
        }
      }
    }
  }
  const frequent = [...counts].filter(([, entry]) => entry.takes >= PHRASE_MIN_TAKES);
  // "sounds good" adds nothing when it only ever came as part of "sounds good to me".
  const kept = frequent.filter(
    ([phrase, entry]) =>
      !frequent.some(
        ([other, longer]) =>
          other !== phrase && longer.count === entry.count && ` ${other} `.includes(` ${phrase} `)
      )
  );
  return kept
    .sort(([a, left], [b, right]) => right.count - left.count || b.length - a.length || a.localeCompare(b))
    .slice(0, MAX_PHRASES)
    .map(([phrase, entry]) => ({ phrase, count: entry.count }));
}

function occurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let from = 0;
  const isLetter = (char: string | undefined) => char !== undefined && /[\p{L}\p{M}\p{N}]/u.test(char);
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) return count;
    if (!isLetter(haystack[at - 1]) && !isLetter(haystack[at + needle.length])) count += 1;
    from = at + needle.length;
  }
}

/** Fixes Flow learned from the user's own edits, with how often the fixed word appears since. */
function topCorrections(
  dictionary: readonly DictationReplacement[],
  texts: readonly string[]
): VoiceProfileRequest["topCorrections"] {
  const lowered = texts.map((text) => text.toLocaleLowerCase());
  return dictionary
    .filter(
      (entry) =>
        entry.learned &&
        codePoints(entry.from) <= CORRECTION_MAX_CHARS &&
        codePoints(entry.to) <= CORRECTION_MAX_CHARS &&
        entry.from.trim() &&
        entry.to.trim()
    )
    .map((entry) => {
      const to = entry.to.trim().toLocaleLowerCase();
      const count = lowered.reduce((sum, text) => sum + occurrences(text, to), 0);
      return { from: entry.from.trim(), to: entry.to.trim(), count: Math.max(1, count) };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_CORRECTIONS);
}

/** Sentences split at end punctuation or line breaks; a take without one is one sentence. */
function sentences(text: string): string[] {
  return (text.match(/[^.!?؟。\n]+(?:[.!?؟。]+|\n|$)/gu) ?? []).map((part) => part.trim()).filter((part) => countDictationWords(part) > 0);
}

function fillerCount(text: string): number {
  let count = 0;
  for (const clause of text.split(CLAUSE_BREAK)) {
    const words = tokens(clause);
    for (let i = 0; i < words.length; i += 1) {
      const word = words[i];
      if (!word) continue;
      const next = words[i + 1];
      if (next && FILLER_PAIRS.has(`${word} ${next}`)) {
        count += 1;
        i += 1;
      } else if (FILLER_WORDS.has(word)) {
        count += 1;
      }
    }
  }
  return count;
}

/** The writing system with the most letters, as a language tag. Latin is taken as English. */
export function detectLanguage(text: string): string | null {
  const scripts: [string, RegExp][] = [
    ["arabic", /\p{Script=Arabic}/gu],
    ["latin", /\p{Script=Latin}/gu],
    ["cyrillic", /\p{Script=Cyrillic}/gu],
    ["hangul", /\p{Script=Hangul}/gu],
    ["kana", /[\p{Script=Hiragana}\p{Script=Katakana}]/gu],
    ["han", /\p{Script=Han}/gu],
    ["devanagari", /\p{Script=Devanagari}/gu],
  ];
  let best: string | null = null;
  let most = 0;
  for (const [script, pattern] of scripts) {
    const found = text.match(pattern)?.length ?? 0;
    if (found > most) {
      best = script;
      most = found;
    }
  }
  switch (best) {
    case "arabic":
      // Letters Persian uses and Arabic doesn't (پ چ ژ گ, Persian kaf and yeh).
      return /[\u067e\u0686\u0698\u06af\u06a9\u06cc]/u.test(text) ? "fa" : "ar";
    case "latin":
      return "en";
    case "cyrillic":
      return "ru";
    case "hangul":
      return "ko";
    case "kana":
      return "ja";
    case "han":
      return /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text) ? "ja" : "zh";
    case "devanagari":
      return "hi";
    default:
      return null;
  }
}

const rate = (part: number, whole: number) => (whole > 0 ? Math.min(1, part / whole) : 0);
const round = (value: number) => Math.round(value * 1000) / 1000;

/**
 * The aggregates the gateway builds "Your Voice" from, taken from this Mac's dictation history.
 * Only counts, rates, frequent short phrases and learned word fixes leave the Mac.
 */
export function buildVoiceProfileRequest(input: {
  history: readonly DictationHistoryEntry[];
  dictionary: readonly DictationReplacement[];
  totalWords: number;
  wordsPerMinute: number | null;
  categories: readonly { category: FlowCategory; words: number }[];
}): VoiceProfileRequest {
  const texts = input.history.map((entry) => entry.text.trim()).filter(Boolean);
  const hours = Array<number>(24).fill(0);
  const weekdays = Array<number>(7).fill(0);
  const languageWords = new Map<string, number>();
  let words = 0;
  let sentenceCount = 0;
  let questions = 0;
  let exclamations = 0;
  let fillers = 0;

  for (const entry of input.history) {
    const text = entry.text.trim();
    const count = countDictationWords(text);
    if (count === 0) continue;
    words += count;
    fillers += fillerCount(text);
    for (const sentence of sentences(text)) {
      sentenceCount += 1;
      if (/[?؟]$/u.test(sentence)) questions += 1;
      else if (/!$/u.test(sentence)) exclamations += 1;
    }
    const at = new Date(entry.createdAt);
    if (!Number.isNaN(at.getTime())) {
      hours[at.getHours()] += count;
      weekdays[at.getDay()] += count;
    }
    const language = detectLanguage(text);
    if (language) languageWords.set(language, (languageWords.get(language) ?? 0) + count);
  }

  const wpm = input.wordsPerMinute;
  return {
    totalWords: Math.max(0, Math.min(1_000_000_000, Math.round(input.totalWords))),
    wordsPerMinute: wpm !== null && Number.isFinite(wpm) ? Math.min(1_000, Math.max(0, Math.round(wpm))) : null,
    topPhrases: topPhrases(texts),
    topCorrections: topCorrections(input.dictionary, texts),
    fillerRate: round(rate(fillers, words)),
    avgSentenceWords: sentenceCount > 0 ? Math.min(1_000, round(words / sentenceCount)) : 0,
    questionRate: round(rate(questions, sentenceCount)),
    exclamationRate: round(rate(exclamations, sentenceCount)),
    hours,
    weekdays,
    categories: input.categories.map(({ category, words }) => ({ category, words: Math.max(0, Math.round(words)) })),
    languages: [...languageWords]
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_LANGUAGES)
      .map(([language, count]) => ({ language, share: round(rate(count, words)) })),
  };
}
