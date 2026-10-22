/** Spoken replies arrive as raw PCM: 16-bit little-endian, mono, 24 kHz. */
export const SPEECH_SAMPLE_RATE = 24_000;

/**
 * Decodes s16le bytes to floats. A chunk can end halfway through a sample;
 * that byte is returned as `leftover` and prepended to the next chunk.
 */
export function decodePcm16(
  chunk: Uint8Array,
  leftover: Uint8Array | null
): { samples: Float32Array<ArrayBuffer>; leftover: Uint8Array | null } {
  let bytes = chunk;
  if (leftover?.length) {
    bytes = new Uint8Array(leftover.length + chunk.length);
    bytes.set(leftover, 0);
    bytes.set(chunk, leftover.length);
  }
  const usable = bytes.length - (bytes.length % 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, usable);
  const samples = new Float32Array(usable / 2);
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = view.getInt16(i * 2, true) / 32768;
  }
  return {
    samples,
    leftover: usable < bytes.length ? bytes.slice(usable) : null,
  };
}

/** Loudness of a slice of samples, 0–1, for the notch waveform. */
export function rms(
  samples: Float32Array,
  from = 0,
  to = samples.length
): number {
  if (to <= from) return 0;
  let sum = 0;
  for (let i = from; i < to; i += 1) sum += samples[i] * samples[i];
  return Math.min(1, Math.sqrt(sum / (to - from)) * 3);
}
