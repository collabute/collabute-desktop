import { describe, expect, it } from "bun:test";
import { mkdtemp, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { AckVoice } from "./ack-voice";

async function setup(phrases = ["On it.", "Got it."]) {
  const directory = await mkdtemp(path.join(tmpdir(), "ack-voice-"));
  const made: string[] = [];
  const make = (fail = false) =>
    new AckVoice({
      directory,
      phrases: () => phrases,
      synthesize: async (text) => {
        if (fail) throw new Error("offline");
        made.push(text);
        return new Uint8Array([text.length]);
      },
      random: () => 0,
    });
  return { directory, made, make };
}

describe("acknowledgement voice", () => {
  it("has nothing to play until prepared", async () => {
    const { make } = await setup();
    expect(make().pick()).toBeNull();
  });

  it("makes each line once and reads it from disk after", async () => {
    const { directory, made, make } = await setup();
    await make().prepare();
    expect(made).toEqual(["On it.", "Got it."]);
    expect((await readdir(directory)).length).toBe(2);

    const fresh = make();
    await fresh.prepare();
    expect(made.length).toBe(2);
    expect(fresh.pick()).not.toBeNull();
  });

  it("doesn't say the same line twice in a row", async () => {
    const { make } = await setup();
    const voice = make();
    await voice.prepare();
    const first = voice.pick();
    const second = voice.pick();
    expect(first?.[0]).not.toBe(second?.[0]);
  });

  it("stays quiet when the lines can't be made", async () => {
    const { make } = await setup();
    const voice = make(true);
    await voice.prepare();
    expect(voice.pick()).toBeNull();
  });
});
