import { describe, expect, test } from "bun:test";
import {
  acceleratorKeyVk,
  FLOW_CHORD_RELEASE_POLL_MS,
  FLOW_CHORD_REPEAT_GAP_MS,
  FlowChord,
  type FlowChordDeps,
  type FlowChordTarget,
} from "./flow-chord";
import type { FlowChordState } from "./voice-platform";

const ACCELERATOR = "Control+Alt+Space";

/** Fake globalShortcut, key state and clock; intervals run by hand. */
function fakeDeps(
  options: { register?: boolean | "throw"; keyState?: boolean } = {}
) {
  const registered = new Map<string, () => void>();
  const intervals = new Map<number, () => void>();
  let nextInterval = 1;
  const fake = {
    now: 1_000,
    /** null: the key state can't be read. */
    keyDown: (options.keyState ?? true) ? (false as boolean | null) : null,
    registered,
    intervals,
    unregistered: [] as string[],
    /** The OS fires the registered chord. */
    fire(accelerator = ACCELERATOR) {
      registered.get(accelerator)?.();
    },
    tick() {
      for (const run of [...intervals.values()]) run();
    },
  };
  const deps: FlowChordDeps = {
    register: (accelerator, onPress) => {
      if (options.register === "throw") throw new Error("bad accelerator");
      if (options.register === false) return false;
      registered.set(accelerator, onPress);
      return true;
    },
    unregister: (accelerator) => {
      registered.delete(accelerator);
      fake.unregistered.push(accelerator);
    },
    keyDown: () => fake.keyDown,
    now: () => fake.now,
    setInterval: (run) => {
      const id = nextInterval++;
      intervals.set(id, run);
      return id;
    },
    clearInterval: (handle) => {
      intervals.delete(handle as number);
    },
  };
  return { deps, fake };
}

function fakeTarget(initial: Partial<FlowChordState> = {}) {
  const calls: string[] = [];
  const target = {
    calls,
    paused: false,
    state: {
      live: false,
      overSpeech: false,
      sessionOpen: false,
      mode: "dictate",
      ...initial,
    } as FlowChordState,
  };
  const api: FlowChordTarget = {
    paused: () => target.paused,
    state: () => target.state,
    hangUp: () => calls.push("hang-up"),
    cutOff: () => calls.push("cut-off"),
    finish: () => calls.push("finish"),
    start: () => calls.push("start"),
  };
  return { target, api };
}

/** One full press: down (the OS fires), then let go. */
function pressAndRelease(
  fake: ReturnType<typeof fakeDeps>["fake"],
  gapMs = 400
) {
  fake.keyDown = true;
  fake.fire();
  fake.keyDown = false;
  fake.tick();
  fake.now += gapMs;
}

describe("FlowChord registration", () => {
  test("registers the chord and listens", () => {
    const { deps, fake } = fakeDeps();
    const chord = new FlowChord(deps, fakeTarget().api);
    expect(chord.current).toBe("off");
    expect(chord.start(ACCELERATOR)).toBe(true);
    expect(chord.current).toBe("listening");
    expect(fake.registered.has(ACCELERATOR)).toBe(true);
    chord.stop();
    expect(fake.unregistered).toEqual([ACCELERATOR]);
    expect(chord.current).toBe("off");
  });

  test("another app has the chord: it says so, and presses do nothing", () => {
    const { deps, fake } = fakeDeps({ register: false });
    const { target, api } = fakeTarget();
    const chord = new FlowChord(deps, api);
    expect(chord.start(ACCELERATOR)).toBe(false);
    expect(chord.current).toBe("failed");
    expect(chord.accelerator).toBeNull();
    fake.fire();
    expect(target.calls).toEqual([]);
    // Nothing to unregister.
    chord.stop();
    expect(fake.unregistered).toEqual([]);
    expect(chord.current).toBe("failed");
  });

  test("a throwing register is a failure, not a crash", () => {
    const { deps } = fakeDeps({ register: "throw" });
    const chord = new FlowChord(deps, fakeTarget().api);
    expect(chord.start(ACCELERATOR)).toBe(false);
    expect(chord.current).toBe("failed");
  });

  test("turnOff clears a failure: Flow is off on purpose", () => {
    const { deps } = fakeDeps({ register: false });
    const chord = new FlowChord(deps, fakeTarget().api);
    chord.start(ACCELERATOR);
    chord.turnOff();
    expect(chord.current).toBe("off");
  });
});

describe("FlowChord: what one press does", () => {
  const cases: [string, Partial<FlowChordState>, string[]][] = [
    ["nothing open: starts Flow", {}, ["start"]],
    [
      "Flow listening: finishes the turn",
      { sessionOpen: true, mode: "agent" },
      ["finish"],
    ],
    [
      "dictation listening: does nothing",
      { sessionOpen: true, mode: "dictate" },
      [],
    ],
    [
      "Flow talking: cuts her off",
      { overSpeech: true, sessionOpen: true, mode: "agent" },
      ["cut-off"],
    ],
    [
      "a live call: hangs up",
      { live: true, overSpeech: true, sessionOpen: true, mode: "agent" },
      ["hang-up"],
    ],
  ];
  for (const [name, state, expected] of cases) {
    test(name, () => {
      const { deps, fake } = fakeDeps();
      const { target, api } = fakeTarget(state);
      const chord = new FlowChord(deps, api);
      chord.start(ACCELERATOR);
      pressAndRelease(fake);
      expect(target.calls).toEqual(expected);
    });
  }

  test("ignored while a shortcut is being captured", () => {
    const { deps, fake } = fakeDeps();
    const { target, api } = fakeTarget();
    target.paused = true;
    const chord = new FlowChord(deps, api);
    chord.start(ACCELERATOR);
    pressAndRelease(fake);
    expect(target.calls).toEqual([]);
  });

  test("reads the session at press time: start, then finish", () => {
    const { deps, fake } = fakeDeps();
    const { target, api } = fakeTarget();
    const chord = new FlowChord(deps, api);
    chord.start(ACCELERATOR);
    pressAndRelease(fake);
    target.state = { ...target.state, sessionOpen: true, mode: "agent" };
    pressAndRelease(fake);
    expect(target.calls).toEqual(["start", "finish"]);
  });
});

describe("FlowChord: a held chord is one press", () => {
  test("repeats while held don't start and then end a turn", () => {
    const { deps, fake } = fakeDeps();
    const { target, api } = fakeTarget();
    const chord = new FlowChord(deps, api);
    chord.start(ACCELERATOR);

    fake.keyDown = true;
    fake.fire();
    // Flow opened its listen; Windows keeps sending the held chord.
    target.state = { ...target.state, sessionOpen: true, mode: "agent" };
    for (let index = 0; index < 20; index += 1) {
      fake.now += 33;
      fake.tick();
      fake.fire();
    }
    expect(target.calls).toEqual(["start"]);
    expect(chord.rawPresses).toBe(21);

    // Let go: the next press is a real one and finishes the turn.
    fake.keyDown = false;
    fake.tick();
    expect(fake.intervals.size).toBe(0);
    fake.now += 300;
    pressAndRelease(fake);
    expect(target.calls).toEqual(["start", "finish"]);
  });

  test("a quick second press after a release still counts", () => {
    const { deps, fake } = fakeDeps();
    const { target, api } = fakeTarget();
    const chord = new FlowChord(deps, api);
    chord.start(ACCELERATOR);
    pressAndRelease(fake, FLOW_CHORD_RELEASE_POLL_MS * 2);
    target.state = { ...target.state, sessionOpen: true, mode: "agent" };
    pressAndRelease(fake);
    expect(target.calls).toEqual(["start", "finish"]);
  });

  test("a release the poll hasn't seen yet still lets the next press count", () => {
    const { deps, fake } = fakeDeps();
    const { target, api } = fakeTarget();
    const chord = new FlowChord(deps, api);
    chord.start(ACCELERATOR);
    fake.keyDown = true;
    fake.fire();
    // Up and down again between two polls: the key reads down, so this one
    // is taken for a repeat. Once the poll sees it up, presses count again.
    fake.now += 10;
    fake.fire();
    expect(target.calls).toEqual(["start"]);
    fake.keyDown = false;
    fake.tick();
    target.state = { ...target.state, sessionOpen: true, mode: "agent" };
    pressAndRelease(fake);
    expect(target.calls).toEqual(["start", "finish"]);
  });

  test("without a key state, events close together are one hold", () => {
    const { deps, fake } = fakeDeps({ keyState: false });
    const { target, api } = fakeTarget();
    const chord = new FlowChord(deps, api);
    chord.start(ACCELERATOR);
    fake.fire();
    target.state = { ...target.state, sessionOpen: true, mode: "agent" };
    // Windows' longest repeat delay (1 s), then repeats.
    fake.now += 1_000;
    fake.fire();
    for (let index = 0; index < 10; index += 1) {
      fake.now += 400;
      fake.fire();
    }
    expect(target.calls).toEqual(["start"]);
    expect(fake.intervals.size).toBe(0);
    // Let go, and press again after the gap.
    fake.now += FLOW_CHORD_REPEAT_GAP_MS;
    fake.fire();
    expect(target.calls).toEqual(["start", "finish"]);
  });

  test("stop() ends the release poll", () => {
    const { deps, fake } = fakeDeps();
    const chord = new FlowChord(deps, fakeTarget().api);
    chord.start(ACCELERATOR);
    fake.keyDown = true;
    fake.fire();
    expect(fake.intervals.size).toBe(1);
    chord.stop();
    expect(fake.intervals.size).toBe(0);
  });
});

describe("acceleratorKeyVk", () => {
  test("reads the chord's last key", () => {
    expect(acceleratorKeyVk("Control+Alt+Space")).toBe(0x20);
    expect(acceleratorKeyVk("Control+Shift+D")).toBe(0x44);
    expect(acceleratorKeyVk("Alt+7")).toBe(0x37);
    expect(acceleratorKeyVk("Control+F1")).toBe(0x70);
    expect(acceleratorKeyVk("F24")).toBe(0x87);
    expect(acceleratorKeyVk("Control+Up")).toBeNull();
  });
});
