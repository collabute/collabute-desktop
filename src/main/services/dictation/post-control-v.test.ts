import { describe, expect, it } from "bun:test";
import { postControlV } from "./post-control-v";
import { inputLayoutForArch, KEYEVENTF_KEYUP, VK } from "./win-input";
import type { WinUser32 } from "./win-user32";

interface SentBatch {
  strokes: { vk: number; up: boolean }[];
  count: number;
  structSize: number;
}

function fakeUser32(
  options: {
    held?: (vk: number, now: number) => boolean;
    accept?: (count: number) => number;
    clock?: { now: () => number };
  } = {}
) {
  const sent: SentBatch[] = [];
  const native: WinUser32 = {
    sendInput: (inputs, count, structSize) => {
      const strokes = [];
      for (let index = 0; index < count; index += 1) {
        const base = index * structSize;
        const layout = inputLayoutForArch("x64")!;
        strokes.push({
          vk: inputs.readUInt16LE(base + layout.wVk),
          up:
            (inputs.readUInt32LE(base + layout.dwFlags) & KEYEVENTF_KEYUP) !==
            0,
        });
      }
      sent.push({ strokes, count, structSize });
      return options.accept ? options.accept(count) : count;
    },
    isKeyDown: (vk) => options.held?.(vk, options.clock?.now() ?? 0) ?? false,
    scanCodeFor: (vk) => (vk === VK.CONTROL ? 0x1d : 0x2f),
    foregroundProcess: () => null,
  };
  return { native, sent };
}

function fakeClock() {
  let time = 0;
  return {
    now: () => time,
    sleep: async (ms: number) => {
      time += ms;
    },
  };
}

const ctrlV = [
  { vk: VK.CONTROL, up: false },
  { vk: VK.V, up: false },
  { vk: VK.V, up: true },
  { vk: VK.CONTROL, up: true },
];

describe("postControlV", () => {
  it("sends Ctrl+V as one SendInput batch with the 64-bit struct size", async () => {
    const { native, sent } = fakeUser32();
    expect(await postControlV({ native, arch: "x64" })).toBe(true);
    expect(sent).toEqual([{ strokes: ctrlV, count: 4, structSize: 40 }]);
  });

  it("uses the same layout on ARM64", async () => {
    const { native, sent } = fakeUser32();
    expect(await postControlV({ native, arch: "arm64" })).toBe(true);
    expect(sent[0]?.structSize).toBe(40);
  });

  it("waits for the user to let go of a modifier first", async () => {
    const clock = fakeClock();
    const { native, sent } = fakeUser32({
      clock,
      held: (vk, now) => vk === VK.RMENU && now < 200,
    });
    expect(await postControlV({ native, arch: "x64", ...clock })).toBe(true);
    expect(clock.now()).toBeGreaterThanOrEqual(200);
    expect(sent).toHaveLength(1);
  });

  it("sends nothing while a modifier stays held", async () => {
    const clock = fakeClock();
    const { native, sent } = fakeUser32({
      clock,
      held: (vk) => vk === VK.LWIN,
    });
    expect(
      await postControlV({ native, arch: "x64", timeoutMs: 500, ...clock })
    ).toBe(false);
    expect(sent).toHaveLength(0);
  });

  it("lets go of V and Ctrl when SendInput stops part way", async () => {
    let calls = 0;
    const { native, sent } = fakeUser32({
      accept: (count) => {
        calls += 1;
        return calls === 1 ? 2 : count;
      },
    });
    expect(await postControlV({ native, arch: "x64" })).toBe(false);
    expect(sent[1]?.strokes).toEqual([
      { vk: VK.V, up: true },
      { vk: VK.CONTROL, up: true },
    ]);
  });

  it("doesn't retry when SendInput was blocked outright", async () => {
    const { native, sent } = fakeUser32({ accept: () => 0 });
    expect(await postControlV({ native, arch: "x64" })).toBe(false);
    expect(sent).toHaveLength(1);
  });

  it("reports failure without user32 or on an unknown arch", async () => {
    expect(await postControlV({ native: null })).toBe(false);
    const { native, sent } = fakeUser32();
    expect(await postControlV({ native, arch: "mips" })).toBe(false);
    expect(sent).toHaveLength(0);
  });
});
