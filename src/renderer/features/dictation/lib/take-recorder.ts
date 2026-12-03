import {
  createPcmDownsampler,
  DICTATION_AUDIO_SAMPLE_RATE,
  MIN_SPEECH_MS,
  speechMsInPcm16,
} from "@shared/dictation-audio";
import { VOICE_TRANSCRIPTION_SAMPLE_RATE } from "@renderer/features/chat/voice-transcription";

/** Half a second of 16 kHz audio per write to the take's file. */
const FLUSH_BYTES = DICTATION_AUDIO_SAMPLE_RATE;

/**
 * Keeps a Flow take's audio on this Mac: the captured 24 kHz PCM, at 16 kHz,
 * appended by main to the take's file as it's spoken.
 */
export function createTakeRecorder(
  send: (takeId: string, pcm: Uint8Array) => void
) {
  const id = crypto.randomUUID();
  const downsample = createPcmDownsampler(
    VOICE_TRANSCRIPTION_SAMPLE_RATE,
    DICTATION_AUDIO_SAMPLE_RATE
  );
  let pending: Uint8Array[] = [];
  let pendingBytes = 0;
  const kept: Uint8Array[] = [];
  let keptBytes = 0;
  let speechMs = 0;

  const flush = () => {
    if (pendingBytes === 0) return;
    const batch = new Uint8Array(pendingBytes);
    let offset = 0;
    for (const chunk of pending) {
      batch.set(chunk, offset);
      offset += chunk.length;
    }
    pending = [];
    pendingBytes = 0;
    kept.push(batch);
    keptBytes += batch.length;
    speechMs += speechMsInPcm16(batch);
    send(id, batch);
  };

  return {
    id,
    push(pcm: Uint8Array): void {
      const chunk = downsample(pcm);
      if (chunk.length === 0) return;
      pending.push(chunk);
      pendingBytes += chunk.length;
      if (pendingBytes >= FLUSH_BYTES) flush();
    },
    /** Sends what's buffered; call before committing or saving the take. */
    flush,
    /** Everything captured so far, including what hasn't been flushed. */
    pcm(): Uint8Array {
      const out = new Uint8Array(keptBytes + pendingBytes);
      let offset = 0;
      for (const chunk of kept) {
        out.set(chunk, offset);
        offset += chunk.length;
      }
      for (const chunk of pending) {
        out.set(chunk, offset);
        offset += chunk.length;
      }
      return out;
    },
    speechMs: () => speechMs,
    hasSpeech: () => speechMs >= MIN_SPEECH_MS,
  };
}

export type TakeRecorder = ReturnType<typeof createTakeRecorder>;
