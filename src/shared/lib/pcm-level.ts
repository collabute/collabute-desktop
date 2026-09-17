export interface PcmLevel {
  rms: number;
  peak: number;
}

/** Raw RMS and peak of little-endian Float32 PCM. Empty buffers are silence. */
export function analyzePcmFloat32(buffer: Buffer): PcmLevel {
  const sampleCount = Math.floor(buffer.length / 4);
  if (sampleCount <= 0) {
    return { rms: 0, peak: 0 };
  }

  const samples = new Float32Array(
    buffer.buffer,
    buffer.byteOffset,
    sampleCount
  );
  let sumSquares = 0;
  let peak = 0;
  for (let index = 0; index < samples.length; index++) {
    const sample = samples[index];
    const magnitude = Math.abs(sample);
    if (magnitude > peak) {
      peak = magnitude;
    }
    sumSquares += sample * sample;
  }

  return {
    rms: Math.sqrt(sumSquares / samples.length),
    peak: Math.min(1, peak),
  };
}

/** Speech-activity scale used by mode / end-of-call detectors. */
export function scaledRmsLevel(rms: number): number {
  return Math.min(1, rms * 3);
}
