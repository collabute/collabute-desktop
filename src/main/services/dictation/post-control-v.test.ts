import { describe, expect, it } from "bun:test";
import { foregroundIsAboveUs, postControlV } from "./post-control-v";
import { inputLayoutForArch, KEYEVENTF_KEYUP, VK } from "./win-input";
import { INTEGRITY, type WinUser32 } from "./win-user32";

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
    foreground?: () => number | "unknown" | null;
    own?: () => number | null;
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
    foregroundIntegrity: options.foreground ?? (() => INTEGRITY.MEDIUM),
    ownIntegrity: options.own ?? (() => INTEGRITY.MEDIUM),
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

  it("sends nothing when the front app is elevated and we aren't", async () => {
    const { native, sent } = fakeUser32({ foreground: () => INTEGRITY.HIGH });
    expect(await postControlV({ native, arch: "x64" })).toBe(false);
    expect(sent).toHaveLength(0);
  });

  it("checks the front app after the modifiers are released", async () => {
    // The user may switch windows while holding a key; check the final one.
    const clock = fakeClock();
    const { native, sent } = fakeUser32({
      clock,
      held: (vk, now) => vk === VK.LSHIFT && now < 200,
      foreground: () => (clock.now() < 200 ? INTEGRITY.MEDIUM : INTEGRITY.HIGH),
    });
    expect(await postControlV({ native, arch: "x64", ...clock })).toBe(false);
    expect(sent).toHaveLength(0);
  });
});

describe("foregroundIsAboveUs", () => {
  const above = (
    foreground: number | "unknown" | null,
    own: number | null
  ): boolean =>
    foregroundIsAboveUs(
      fakeUser32({ foreground: () => foreground, own: () => own }).native
    );

  it("compares integrity levels the way UIPI does", () => {
    expect(above(INTEGRITY.HIGH, INTEGRITY.MEDIUM)).toBe(true);
    expect(above(INTEGRITY.SYSTEM, INTEGRITY.HIGH)).toBe(true);
    expect(above(INTEGRITY.MEDIUM, INTEGRITY.MEDIUM)).toBe(false);
    expect(above(INTEGRITY.LOW, INTEGRITY.MEDIUM)).toBe(false);
    expect(above(INTEGRITY.HIGH, INTEGRITY.HIGH)).toBe(false);
  });

  it("treats an unreadable front app as above us unless we run at System", () => {
    expect(above("unknown", INTEGRITY.LOW)).toBe(true);
    expect(above("unknown", INTEGRITY.MEDIUM)).toBe(true);
    // Even elevated, an unreadable front app may be a System process.
    expect(above("unknown", INTEGRITY.HIGH)).toBe(true);
    expect(above("unknown", INTEGRITY.SYSTEM)).toBe(false);
    expect(above("unknown", 0x5000)).toBe(false);
  });

  it("assumes we are low when our own token can't be read", () => {
    expect(above(INTEGRITY.HIGH, null)).toBe(true);
    expect(above(INTEGRITY.MEDIUM, null)).toBe(true);
    expect(above(INTEGRITY.LOW, null)).toBe(false);
    expect(above(0, null)).toBe(false);
    expect(above("unknown", null)).toBe(true);
  });

  it("has nothing to protect when no window is in front", () => {
    expect(above(null, INTEGRITY.MEDIUM)).toBe(false);
    expect(above(null, null)).toBe(false);
  });

  it("assumes blocked if a lookup throws", () => {
    const { native } = fakeUser32({
      foreground: () => {
        throw new Error("koffi");
      },
    });
    expect(foregroundIsAboveUs(native)).toBe(true);
    const own = fakeUser32({
      foreground: () => INTEGRITY.MEDIUM,
      own: () => {
        throw new Error("koffi");
      },
    });
    expect(foregroundIsAboveUs(own.native)).toBe(true);
  });
});
