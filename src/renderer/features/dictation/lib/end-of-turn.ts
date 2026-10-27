/**
 * When a spoken request to the agent is over.
 *
 * The transcript trails the voice by ~0.3–0.5s, so waiting on it alone kept
 * the agent idle ~1.7s after the user stopped. The mic level says sooner:
 * once it has been quiet a moment and the words have settled, the turn ends.
 * In a noisy room the level may never drop, so a settled transcript still
 * ends the turn on its own, as before.
 */
export const VOICE_LEVEL_THRESHOLD = 0.2;
/** Mic quiet this long, with the words settled, ends the turn. */
export const QUIET_MIC_MS = 800;
export const SETTLED_TRANSCRIPT_MS = 450;
/** Transcript unchanged this long ends the turn whatever the mic says. */
export const SILENT_TRANSCRIPT_MS = 1_300;
/**
 * Mid-sentence ("book a room for, um…") people stop to think. A turn that
 * sounds unfinished gets this long instead.
 */
export const UNFINISHED_QUIET_MS = 2_200;
export const UNFINISHED_SILENT_MS = 3_000;

/** Words a finished request rarely ends on: the speaker is still going. */
const TRAILING_WORDS = new Set([
  "and", "or", "but", "so", "because", "then", "if", "when", "that", "which",
  "the", "a", "an", "my", "your", "our", "their", "this", "to", "of", "for",
  "with", "from", "about", "on", "in", "at", "by", "like", "is", "are", "was",
  "can", "could", "would", "should", "will", "also", "um", "uh", "erm", "hmm",
  "i", "we", "it's", "i'm", "let's",
]);

/** The words so far stop mid-thought: a filler, a linking word, or a comma. */
export function soundsUnfinished(transcript: string): boolean {
  const text = transcript.trim().toLowerCase();
  if (!text) return false;
  if (/(,|…|\.\.\.|-)$/.test(text)) return true;
  if (/[.!?]$/.test(text)) return false;
  const last = text.replace(/[’]/g, "'").match(/[\p{L}']+$/u)?.[0] ?? "";
  return TRAILING_WORDS.has(last);
}

export function isSpeechLevel(level: number): boolean {
  return level >= VOICE_LEVEL_THRESHOLD;
}

export function shouldEndTurn(input: {
  now: number;
  heardWords: boolean;
  lastSpeechAt: number;
  transcriptChangedAt: number;
  /** The words so far; an unfinished-sounding end waits longer. */
  transcript?: string;
}): boolean {
  if (!input.heardWords) return false;
  const unfinished = soundsUnfinished(input.transcript ?? "");
  const settledFor = input.now - input.transcriptChangedAt;
  if (settledFor > (unfinished ? UNFINISHED_SILENT_MS : SILENT_TRANSCRIPT_MS)) return true;
  // A quiet mic may never cross the threshold; then only the transcript rule
  // applies, or every short pause would end the turn.
  if (input.lastSpeechAt === 0) return false;
  return (
    input.now - input.lastSpeechAt > (unfinished ? UNFINISHED_QUIET_MS : QUIET_MIC_MS) &&
    settledFor > SETTLED_TRANSCRIPT_MS
  );
}
