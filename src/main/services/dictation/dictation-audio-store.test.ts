import { afterEach, describe, expect, it, spyOn } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DictationAudioStore } from "./dictation-audio-store";

const TAKE = "take0001-aaaa";
const dirs: string[] = [];

function store(ids: string[] = ["entry001-bbbb"]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dictation-audio-"));
  dirs.push(dir);
  return { dir, audio: new DictationAudioStore(dir, () => ids.shift() ?? "entry999-zzzz") };
}

/** `ms` of a loud 16 kHz tone. */
function speech(ms: number): Uint8Array {
  const bytes = new Uint8Array((16_000 * ms) / 1000 * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < bytes.length / 2; i += 1) view.setInt16(i * 2, Math.round(Math.sin(i / 3) * 9_000), true);
  return bytes;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("dictation audio store", () => {
  it("keeps a take as the entry's WAV", async () => {
    const { dir, audio } = store();
    audio.append(TAKE, speech(500));
    audio.append(TAKE, speech(500));
    expect(await audio.keepTake(TAKE, "entry001-bbbb")).toBe(1_000);
    expect(fs.readdirSync(dir)).toEqual(["entry001-bbbb.wav"]);
    expect((await audio.read("entry001-bbbb"))?.length).toBe(44 + 32_000);
    audio.append(TAKE, speech(100));
    expect(fs.readdirSync(dir)).toEqual(["entry001-bbbb.wav"]);
  });

  it("recovers a take left behind with speech and deletes one without", async () => {
    const { dir, audio } = store(["recover1-cccc"]);
    fs.writeFileSync(path.join(dir, "take-crashed1-dddd.pcm"), speech(1_000));
    fs.writeFileSync(path.join(dir, "take-silent01-eeee.pcm"), new Uint8Array(32_000));
    fs.writeFileSync(path.join(dir, "cutoff01-gggg.wav.tmp"), new Uint8Array(100));
    const recovered = await audio.recover();
    expect(recovered.map((take) => [take.entryId, take.audioMs])).toEqual([["recover1-cccc", 1_000]]);
    expect(fs.readdirSync(dir)).toEqual(["recover1-cccc.wav"]);
  });

  it("prunes audio of entries no longer kept", async () => {
    const { dir, audio } = store(["entry001-bbbb", "entry002-ffff"]);
    audio.append(TAKE, speech(200));
    await audio.keepTake(TAKE, "entry001-bbbb");
    audio.append("take0002-aaaa", speech(200));
    await audio.keepTake("take0002-aaaa", "entry002-ffff");
    expect([...(await audio.prune(new Set(["entry002-ffff"])))]).toEqual(["entry002-ffff"]);
    expect(fs.readdirSync(dir)).toEqual(["entry002-ffff.wav"]);
  });

  it("stops writing a take after a write error instead of reopening per chunk", async () => {
    const { dir, audio } = store();
    // A folder where the take's file should be: opening it fails.
    fs.mkdirSync(path.join(dir, `take-${TAKE}.pcm`));
    const opens = spyOn(fs, "createWriteStream");
    try {
      audio.append(TAKE, speech(100));
      await new Promise((resolve) => setTimeout(resolve, 50));
      audio.append(TAKE, speech(100));
      audio.append(TAKE, speech(100));
      expect(opens).toHaveBeenCalledTimes(1);
      expect(await audio.keepTake(TAKE, "entry001-bbbb")).toBeNull();
    } finally {
      opens.mockRestore();
    }
  });

  it("leaves the take's PCM in place when the WAV write fails", async () => {
    const { dir, audio } = store(["recover1-cccc"]);
    audio.append(TAKE, speech(1_000));
    const rename = spyOn(fs.promises, "rename").mockRejectedValue(new Error("disk full"));
    try {
      expect(await audio.keepTake(TAKE, "entry001-bbbb")).toBeNull();
    } finally {
      rename.mockRestore();
    }
    expect(fs.readdirSync(dir)).toEqual([`take-${TAKE}.pcm`]);
    expect(fs.statSync(path.join(dir, `take-${TAKE}.pcm`)).size).toBe(32_000);
    const recovered = await audio.recover();
    expect(recovered.map((take) => take.audioMs)).toEqual([1_000]);
    expect(fs.readdirSync(dir)).toEqual(["recover1-cccc.wav"]);
    // Windows stat mode is 0o666 for every writable file. It does not report
    // the ACL, and the 0o600 passed to open is not stored there.
    if (process.platform !== "win32") {
      expect(fs.statSync(path.join(dir, "recover1-cccc.wav")).mode & 0o777).toBe(0o600);
    }
  });

  it("ignores ids that could leave the folder", async () => {
    const { dir, audio } = store();
    audio.append("../../x", speech(100));
    expect(await audio.read("../secret")).toBeNull();
    expect(fs.readdirSync(dir)).toEqual([]);
  });
});
