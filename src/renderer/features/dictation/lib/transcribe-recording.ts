import {
  DICTATION_AUDIO_SAMPLE_RATE,
  upsamplePcm16,
  wavPcm,
} from "@shared/dictation-audio";
import {
  isNoTranscriptError,
  joinTranscript,
  speechLanguage,
  transcriptionLanguageOptions,
  VOICE_TRANSCRIPTION_SAMPLE_RATE,
} from "@renderer/features/chat/voice-transcription";
import { pcmBytesFor } from "@renderer/features/chat/lib/pcm-chunker";
import { createTranscriptAccumulator } from "@renderer/features/chat/lib/transcript-accumulator";

const CHUNK_BYTES = pcmBytesFor(100, VOICE_TRANSCRIPTION_SAMPLE_RATE);
const LEAD_SILENCE_BYTES = pcmBytesFor(300, VOICE_TRANSCRIPTION_SAMPLE_RATE);
/** 100 ms of audio every 25 ms: four times real time. */
const CHUNK_INTERVAL_MS = 25;
/** Streams the provider ends early (on a pause) are reopened for the rest. */
const MAX_STREAMS = 30;
/** Less than this left when a stream ends early isn't worth a new one. */
const TAIL_BYTES = pcmBytesFor(300, VOICE_TRANSCRIPTION_SAMPLE_RATE);
/** Beyond feeding the audio, the model gets this long to answer. */
const ANSWER_MS = 30_000;

/**
 * Transcribes a saved take (the WAV kept on this Mac) through the same
 * streaming speech model as live dictation, fed faster than real time.
 * Called only when the user presses Retry; it's the one time audio leaves the Mac.
 */
export async function transcribeRecording(wav: Uint8Array): Promise<string> {
  const pcm = upsamplePcm16(
    wavPcm(wav),
    DICTATION_AUDIO_SAMPLE_RATE,
    VOICE_TRANSCRIPTION_SAMPLE_RATE
  );
  const [[{ createGateway }, { experimental_streamTranscribe }], language] =
    await Promise.all([
      Promise.all([import("@ai-sdk/gateway"), import("ai")]),
      speechLanguage(),
    ]);
  const feedMs = (pcm.length / CHUNK_BYTES) * CHUNK_INTERVAL_MS;
  const abort = new AbortController();
  const deadline = window.setTimeout(() => abort.abort(), feedMs + ANSWER_MS);
  let offset = 0;
  let heard = "";
  try {
    for (let streams = 0; streams < MAX_STREAMS; streams += 1) {
      const setup = await window.collabute.speechInput.getVoiceToken();
      const startedAt = offset;
      let timer = 0;
      const audio = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(LEAD_SILENCE_BYTES));
        },
        pull(controller) {
          return new Promise<void>((resolve) => {
            timer = window.setTimeout(() => {
              if (offset >= pcm.length) controller.close();
              else {
                controller.enqueue(pcm.slice(offset, offset + CHUNK_BYTES));
                offset += CHUNK_BYTES;
              }
              resolve();
            }, CHUNK_INTERVAL_MS);
          });
        },
        cancel() {
          window.clearTimeout(timer);
        },
      });
      const result = experimental_streamTranscribe({
        model: createGateway({ apiKey: setup.token }).transcription(
          setup.model
        ),
        audio,
        inputAudioFormat: {
          type: "audio/pcm",
          rate: VOICE_TRANSCRIPTION_SAMPLE_RATE,
        },
        providerOptions: transcriptionLanguageOptions(language),
        abortSignal: abort.signal,
      });
      const accumulator = createTranscriptAccumulator();
      let text = "";
      try {
        for await (const part of result.fullStream) {
          if (part.type === "error") throw part.error;
          if (
            part.type === "transcript-delta" ||
            part.type === "transcript-partial" ||
            part.type === "transcript-final"
          ) {
            accumulator.push(part);
          }
        }
        text = (await Promise.resolve(result.text)).trim();
      } catch (error) {
        if (!isNoTranscriptError(error)) throw error;
      }
      heard = joinTranscript(heard, text || accumulator.text());
      if (pcm.length - offset < TAIL_BYTES || offset === startedAt) break;
    }
  } finally {
    window.clearTimeout(deadline);
  }
  return heard;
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
