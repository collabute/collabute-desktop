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

export function isSpeechLevel(level: number): boolean {
  return level >= VOICE_LEVEL_THRESHOLD;
}

export function shouldEndTurn(input: {
  now: number;
  heardWords: boolean;
  lastSpeechAt: number;
  transcriptChangedAt: number;
}): boolean {
  if (!input.heardWords) return false;
  const settledFor = input.now - input.transcriptChangedAt;
  if (settledFor > SILENT_TRANSCRIPT_MS) return true;
  // A quiet mic may never cross the threshold; then only the transcript rule
  // applies, or every short pause would end the turn.
  if (input.lastSpeechAt === 0) return false;
  return (
    input.now - input.lastSpeechAt > QUIET_MIC_MS &&
    settledFor > SETTLED_TRANSCRIPT_MS
  );
}
