import { describe, expect, it } from "bun:test";
import {
  createPcmDownsampler,
  dictationTakeOutcome,
  DICTATION_AUDIO_KEEP_MS,
  formatTakeLength,
  planDictationAudioPrune,
  recoverableTakes,
  savedAudioIds,
  speechMsInPcm16,
  upsamplePcm16,
  pcm16ToWav,
  wavPcm,
} from "./dictation-audio";

const ID_A = "aaaaaaaa-1111";
const ID_B = "bbbbbbbb-2222";
const ID_C = "cccccccc-3333";
const DAY = 24 * 60 * 60_000;

function pcm(samples: number[]): Uint8Array {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  samples.forEach((sample, i) => view.setInt16(i * 2, sample, true));
  return bytes;
}

function samplesOf(bytes: Uint8Array): number[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  return Array.from({ length: bytes.length / 2 }, (_, i) =>
    view.getInt16(i * 2, true)
  );
}

/** `ms` of a tone at `amplitude` (0–1), 16 kHz. */
function tone(ms: number, amplitude: number): Uint8Array {
  const count = (16_000 * ms) / 1000;
  return pcm(
    Array.from({ length: count }, (_, i) =>
      Math.round(Math.sin(i / 3) * amplitude * 32767)
    )
  );
}

describe("dictation take outcome", () => {
  it("keeps a broken take that had speech as failed", () => {
    expect(
      dictationTakeOutcome({
        text: "half a sen",
        failed: true,
        speechMs: 2_000,
      })
    ).toBe("failed");
  });

  it("saves a take that came back empty while the mic heard speech", () => {
    expect(
      dictationTakeOutcome({ text: "", failed: false, speechMs: 1_500 })
    ).toBe("failed");
  });

  it("discards silence, even when the stream failed", () => {
    expect(
      dictationTakeOutcome({ text: "", failed: true, speechMs: 100 })
    ).toBe("discard");
    expect(
      dictationTakeOutcome({ text: "  ", failed: false, speechMs: 0 })
    ).toBe("discard");
  });

  it("commits a normal take", () => {
    expect(
      dictationTakeOutcome({
        text: "Hello there",
        failed: false,
        speechMs: 1_000,
      })
    ).toBe("commit");
    expect(
      dictationTakeOutcome({ text: "Hi", failed: true, speechMs: 0 })
    ).toBe("commit");
  });
});

describe("speech in pcm", () => {
  it("counts loud frames and ignores a quiet room", () => {
    expect(speechMsInPcm16(tone(1_000, 0.3))).toBe(1_000);
    expect(speechMsInPcm16(tone(1_000, 0.005))).toBe(0);
    expect(speechMsInPcm16(new Uint8Array(0))).toBe(0);
  });
});

describe("retention pruning", () => {
  const now = 100 * DAY;

  it("drops audio older than 14 days and audio of deleted entries", () => {
    const files = [
      {
        name: `${ID_A}.wav`,
        size: 10,
        mtimeMs: now - DICTATION_AUDIO_KEEP_MS - 1,
      },
      { name: `${ID_B}.wav`, size: 10, mtimeMs: now - DAY },
      { name: `${ID_C}.wav`, size: 10, mtimeMs: now - DAY },
    ];
    expect(
      planDictationAudioPrune(files, new Set([ID_A, ID_B]), now).sort()
    ).toEqual([`${ID_A}.wav`, `${ID_C}.wav`].sort());
  });

  it("drops the oldest first until the rest fits the size cap", () => {
    const files = [
      { name: `${ID_B}.wav`, size: 60, mtimeMs: now - 2 * DAY },
      { name: `${ID_A}.wav`, size: 60, mtimeMs: now - 3 * DAY },
      { name: `${ID_C}.wav`, size: 60, mtimeMs: now - DAY },
    ];
    const keep = new Set([ID_A, ID_B, ID_C]);
    expect(
      planDictationAudioPrune(files, keep, now, {
        maxAgeMs: DICTATION_AUDIO_KEEP_MS,
        maxBytes: 130,
      })
    ).toEqual([`${ID_A}.wav`]);
    expect(
      planDictationAudioPrune(files, keep, now, {
        maxAgeMs: DICTATION_AUDIO_KEEP_MS,
        maxBytes: 50,
      })
    ).toEqual([`${ID_A}.wav`, `${ID_B}.wav`, `${ID_C}.wav`]);
  });

  it("leaves in-progress takes and unknown files alone", () => {
    const files = [
      { name: `take-${ID_A}.pcm`, size: 999, mtimeMs: 0 },
      { name: ".DS_Store", size: 1, mtimeMs: 0 },
    ];
    expect(planDictationAudioPrune(files, new Set(), now)).toEqual([]);
  });
});

describe("recovery listing", () => {
  it("lists takes left behind, oldest first, and skips other files", () => {
    const files = [
      { name: `take-${ID_B}.pcm`, size: 3_200, mtimeMs: 20 },
      { name: `${ID_C}.wav`, size: 3_200, mtimeMs: 5 },
      { name: `take-${ID_A}.pcm`, size: 3_200, mtimeMs: 10 },
      { name: "take-../../etc.pcm", size: 3_200, mtimeMs: 1 },
    ];
    expect(recoverableTakes(files).map((take) => take.takeId)).toEqual([
      ID_A,
      ID_B,
    ]);
  });

  it("knows which entries still have audio", () => {
    const files = [
      { name: `${ID_A}.wav`, size: 4_000, mtimeMs: 1 },
      { name: `${ID_B}.wav`, size: 44, mtimeMs: 1 },
      { name: `take-${ID_C}.pcm`, size: 4_000, mtimeMs: 1 },
    ];
    expect([...savedAudioIds(files)]).toEqual([ID_A]);
  });
});

describe("pcm helpers", () => {
  it("downsamples 24 kHz to 16 kHz across chunk boundaries", () => {
    const down = createPcmDownsampler(24_000, 16_000);
    const input = pcm(Array.from({ length: 2_400 }, () => 1_000));
    const whole = [
      ...down(input.subarray(0, 1_001)),
      ...down(input.subarray(1_001)),
    ];
    expect(whole.length / 2).toBe(1_600);
    expect(new Set(samplesOf(Uint8Array.from(whole)))).toEqual(
      new Set([1_000])
    );
  });

  it("upsamples back to the stream rate", () => {
    const up = upsamplePcm16(pcm([0, 300]), 16_000, 24_000);
    expect(samplesOf(up)).toEqual([0, 200, 300]);
  });

  it("writes a WAV that reads back to its samples", () => {
    const data = pcm([1, -1, 5]);
    const wav = pcm16ToWav(data);
    expect(new TextDecoder().decode(wav.subarray(0, 4))).toBe("RIFF");
    expect(samplesOf(wavPcm(wav).slice())).toEqual([1, -1, 5]);
  });

  it("formats a take's length", () => {
    expect(formatTakeLength(42_000)).toBe("0:42");
    expect(formatTakeLength(725_400)).toBe("12:05");
  });
});
