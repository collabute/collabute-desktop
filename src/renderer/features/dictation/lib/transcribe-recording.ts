import {
  DICTATION_AUDIO_SAMPLE_RATE,
  pcm16ToWav,
} from "@shared/dictation-audio";
import { speechLanguage } from "@renderer/features/chat/voice-transcription";

/**
 * The finished take, through MAI-Transcribe 2.5. Null when the request fails;
 * the caller keeps the audio so the user can retry.
 */
export async function transcribeFlowPcm(
  pcm: Uint8Array
): Promise<string | null> {
  return transcribeWav(pcm16ToWav(pcm, DICTATION_AUDIO_SAMPLE_RATE));
}

/** A saved take's WAV. Throws when transcription fails so Retry can try again. */
export async function transcribeRecording(wav: Uint8Array): Promise<string> {
  const text = await transcribeWav(wav);
  if (!text) throw new Error("FLOW_TRANSCRIBE_FAILED");
  return text;
}

async function transcribeWav(wav: Uint8Array): Promise<string | null> {
  try {
    const language = await speechLanguage();
    return await window.collabute.dictation.transcribe(wav, language);
  } catch {
    return null;
  }
}

/**
 * Retry for a failed take: transcribe its saved audio, then hand the words
 * to main, which stores them on the entry. Resolves what was stored (null if
 * it failed again); `busy` when the entry is already being retried.
 * `claimed`: main already claimed this retry (Retry on the notch).
 */
export async function retryDictationTake(
  entryId: string,
  claimed = false
): Promise<{ text: string | null; busy?: boolean }> {
  const api = window.collabute.dictation;
  if (!claimed && !(await api.beginRetry(entryId).catch(() => false))) {
    return { text: null, busy: true };
  }
  let text: string | null = null;
  try {
    const wav = await api.readAudio(entryId);
    if (wav) text = (await transcribeRecording(wav)).trim() || null;
  } catch (error) {
    console.warn(
      "[Dictation] Retry failed:",
      error instanceof Error ? error.name : "unknown"
    );
  }
  const result = await api.retryResult(entryId, text).catch(() => null);
  return { text: result?.text ?? null };
}
