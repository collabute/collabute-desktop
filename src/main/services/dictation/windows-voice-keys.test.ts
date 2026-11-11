import { describe, expect, test } from "bun:test";
import type { VoiceShortcutHealth } from "../../../shared/voice-shortcut-health";
import { WINDOWS_FLOW_ACCELERATOR } from "../../../shared/flow-shortcut";
import type { CommandTapHandlers } from "./mac-command-tap";
import { DictationTapUnavailable } from "./mac-command-tap";
import type { FlowChordState } from "./voice-platform";
import {
  WindowsVoiceKeys,
  type WindowsVoiceKeysDeps,
} from "./windows-voice-keys";

type TapOutcome = "ready" | "fail" | "throw" | "silent";

/**
 * Fake Electron and Win32: globalShortcut is a map; the keyboard hook does
 * what `tap` says. Nothing from Electron is loaded (no mock.module).
 */
function setup(
  options: {
    tap?: TapOutcome;
    taken?: string[];
  } = {}
) {
  const registered = new Map<string, () => void>();
  const taps: { handlers: CommandTapHandlers; stopped: boolean }[] = [];
  const health: VoiceShortcutHealth[] = [];
  const calls: string[] = [];
  const samples: { commandDown: boolean; otherKey: boolean }[] = [];
  let state: FlowChordState = {
    live: false,
    overSpeech: false,
    speaking: false,
    sessionOpen: false,
    mode: "dictate",
  };
  let capturing = false;

  const deps: WindowsVoiceKeysDeps = {
    startKeyTap: (handlers) => {
      const entry = { handlers, stopped: false };
      taps.push(entry);
      const outcome = options.tap ?? "ready";
      if (outcome === "throw") throw new Error("koffi missing");
      if (outcome === "ready") handlers.onReady?.();
      if (outcome === "fail")
        handlers.onFailed?.(new DictationTapUnavailable());
      return () => {
        entry.stopped = true;
      };
    },
    register: (accelerator, onPress) => {
      if (options.taken?.includes(accelerator)) return false;
      registered.set(accelerator, onPress);
      return true;
    },
    unregister: (accelerator) => {
      registered.delete(accelerator);
    },
    keyDown: () => false,
    now: () => 0,
    setInterval: () => 1,
    clearInterval: () => {},
  };

  const keys = new WindowsVoiceKeys(deps, {
    onSample: (sample) => samples.push(sample),
    onCombo: () => calls.push("toggle"),
    flow: {
      paused: () => capturing,
      state: () => state,
      hangUp: () => calls.push("hang-up"),
      cutOff: () => calls.push("cut-off"),
      finish: () => calls.push("finish"),
      start: () => calls.push("start"),
    },
    onHealth: (next) => health.push(next),
  });

  return {
    keys,
    deps,
    registered,
    taps,
    health,
    calls,
    samples,
    setState: (next: Partial<FlowChordState>) => {
      state = { ...state, ...next };
    },
    setCapturing: (value: boolean) => {
      capturing = value;
    },
    pressFlow: () => registered.get(WINDOWS_FLOW_ACCELERATOR)?.(),
  };
}

const CTRL_TAP = { kind: "modifier", modifier: "control" } as const;
const FLOW = WINDOWS_FLOW_ACCELERATOR;

describe("WindowsVoiceKeys: binding", () => {
  test("the Ctrl double-tap hook and Flow's chord both listen", () => {
    const h = setup();
    expect(h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: FLOW })).toBe(
      true
    );
    expect(h.taps).toHaveLength(1);
    expect([...h.registered.keys()]).toEqual([FLOW]);
    expect(h.keys.current).toEqual({ dictation: "ok", flow: "ok" });
    h.taps[0]!.handlers.onCommandFlag(true);
    h.taps[0]!.handlers.onOtherKeyDown?.();
    expect(h.samples).toEqual([
      { commandDown: true, otherKey: false },
      { commandDown: true, otherKey: true },
    ]);
  });

  test("Flow's chord registers, and a press starts Flow", () => {
    const h = setup();
    h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: FLOW });
    h.pressFlow();
    expect(h.calls).toEqual(["start"]);
  });

  test("Flow's chord is taken: Flow says failed, dictation still works", () => {
    const h = setup({ taken: [FLOW] });
    const infos: string[] = [];
    const warnings: string[] = [];
    h.deps.log = (message) => infos.push(message);
    h.deps.warn = (message) => warnings.push(message);
    expect(h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: FLOW })).toBe(
      true
    );
    expect(h.keys.current).toEqual({ dictation: "ok", flow: "failed" });
    expect(h.health.at(-1)).toEqual({ dictation: "ok", flow: "failed" });
    // Another app holding the chord is a warning, not routine information.
    expect(warnings).toEqual([
      `[VoiceAgent] ${FLOW} is taken by another app; Flow's shortcut is off`,
    ]);
    expect(infos.some((line) => line.includes("taken by another app"))).toBe(
      false
    );
  });

  test("Flow off on purpose (signed out, or dictation took its chord)", () => {
    const h = setup();
    h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: null });
    expect(h.registered.size).toBe(0);
    expect(h.keys.current.flow).toBe("off");
  });
});

describe("WindowsVoiceKeys: the hook fails, Flow still starts", () => {
  for (const outcome of ["fail", "throw"] as const) {
    test(`hook ${outcome === "fail" ? "reports a failure" : "throws"}`, () => {
      const h = setup({ tap: outcome });
      expect(h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: FLOW })).toBe(
        true
      );
      expect(h.keys.current).toEqual({ dictation: "failed", flow: "ok" });
      h.pressFlow();
      expect(h.calls).toEqual(["start"]);
    });
  }

  test("the hook dies later: dictation turns failed, Flow keeps working", () => {
    const h = setup();
    h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: FLOW });
    h.taps[0]!.handlers.onFailed?.(new DictationTapUnavailable());
    expect(h.taps[0]!.stopped).toBe(true);
    expect(h.keys.current).toEqual({ dictation: "failed", flow: "ok" });
    h.pressFlow();
    expect(h.calls).toEqual(["start"]);
  });

  test("a hook from an earlier bind can't report into this one", () => {
    const h = setup({ tap: "silent" });
    h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: FLOW });
    const old = h.taps[0]!;
    h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: FLOW });
    expect(old.stopped).toBe(true);
    old.handlers.onFailed?.(new DictationTapUnavailable());
    old.handlers.onCommandFlag(true);
    expect(h.keys.current.dictation).toBe("pending");
    expect(h.samples).toEqual([]);
    h.taps[1]!.handlers.onReady?.();
    expect(h.keys.current.dictation).toBe("ok");
  });
});

describe("WindowsVoiceKeys: combo shortcuts", () => {
  test("a combo registers next to Flow's chord", () => {
    const h = setup();
    const combo = { kind: "combo", accelerator: "Control+Shift+D" } as const;
    expect(h.keys.bind({ shortcut: combo, flowAccelerator: FLOW })).toBe(true);
    expect(h.taps).toHaveLength(0);
    expect([...h.registered.keys()].sort()).toEqual(
      ["Control+Shift+D", FLOW].sort()
    );
    h.registered.get("Control+Shift+D")?.();
    expect(h.calls).toEqual(["toggle"]);
  });

  test("a taken combo returns false and says failed; Flow still listens", () => {
    const h = setup({ taken: ["Control+Shift+D"] });
    const combo = { kind: "combo", accelerator: "Control+Shift+D" } as const;
    expect(h.keys.bind({ shortcut: combo, flowAccelerator: FLOW })).toBe(false);
    expect(h.keys.current).toEqual({ dictation: "failed", flow: "ok" });
  });
});

describe("WindowsVoiceKeys: capturing a shortcut", () => {
  test("lets go of Flow's chord and the combo, keeps the hook", () => {
    const h = setup();
    const combo = { kind: "combo", accelerator: "Control+Shift+D" } as const;
    h.keys.bind({ shortcut: combo, flowAccelerator: FLOW });
    h.keys.beginCapture();
    expect(h.registered.size).toBe(0);
    // Nothing broke, but neither listens now: not "ok", not "failed".
    expect(h.keys.current).toEqual({ dictation: "pending", flow: "pending" });
    expect(h.health.at(-1)).toEqual({ dictation: "pending", flow: "pending" });
  });

  test("a hook keeps its health while capturing; only Flow's chord is let go", () => {
    const h = setup();
    h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: FLOW });
    h.keys.beginCapture();
    expect(h.taps[0]!.stopped).toBe(false);
    expect(h.keys.current).toEqual({ dictation: "ok", flow: "pending" });
  });

  test("a Flow that is off stays off while capturing", () => {
    const h = setup();
    h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: null });
    h.keys.beginCapture();
    expect(h.keys.current).toEqual({ dictation: "ok", flow: "off" });
  });

  test("a failed save while capturing: nothing listens, and health doesn't claim it does", () => {
    const h = setup({ taken: ["Control+Shift+D"] });
    h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: FLOW });
    h.keys.beginCapture();
    // What setShortcut does: try the new combo, which another app has.
    const combo = { kind: "combo", accelerator: "Control+Shift+D" } as const;
    expect(h.keys.bind({ shortcut: combo, flowAccelerator: FLOW })).toBe(false);
    expect(h.keys.current).toEqual({ dictation: "failed", flow: "ok" });
    h.keys.suspend();
    expect(h.registered.size).toBe(0);
    expect(h.taps.every((tap) => tap.stopped)).toBe(true);
    expect(h.keys.current).toEqual({ dictation: "pending", flow: "pending" });
    // The box closes: the old shortcut is bound again and says so.
    h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: FLOW });
    expect(h.keys.current).toEqual({ dictation: "ok", flow: "ok" });
  });

  test("suspend keeps an off Flow off", () => {
    const h = setup();
    h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: null });
    h.keys.suspend();
    expect(h.keys.current).toEqual({ dictation: "pending", flow: "off" });
  });

  test("binding again afterwards (save or cancel) puts the chord back", () => {
    const h = setup();
    h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: FLOW });
    h.keys.beginCapture();
    expect(h.registered.has(FLOW)).toBe(false);
    h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: FLOW });
    expect(h.registered.has(FLOW)).toBe(true);
    h.pressFlow();
    expect(h.calls).toEqual(["start"]);
  });
});

describe("WindowsVoiceKeys: Flow's chord in each session state", () => {
  test("start, finish, cut off, hang up; dictation is left alone", () => {
    const h = setup();
    h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: FLOW });
    h.pressFlow();
    h.setState({ sessionOpen: true, mode: "agent" });
    h.pressFlow();
    h.setState({ overSpeech: true });
    h.pressFlow();
    h.setState({ live: true });
    h.pressFlow();
    h.setState({ live: false, overSpeech: false, mode: "dictate" });
    h.pressFlow();
    h.setCapturing(true);
    h.setState({ sessionOpen: false });
    h.pressFlow();
    expect(h.calls).toEqual(["start", "finish", "cut-off", "hang-up"]);
  });

  test("a press while Flow says a short acknowledgement stops it", () => {
    const h = setup();
    h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: FLOW });
    h.setState({ speaking: true, mode: "agent" });
    h.pressFlow();
    expect(h.calls).toEqual(["cut-off"]);
  });
});

describe("WindowsVoiceKeys: release", () => {
  test("stops the hook and unregisters everything", () => {
    const h = setup();
    h.keys.bind({ shortcut: CTRL_TAP, flowAccelerator: FLOW });
    h.keys.release();
    expect(h.taps[0]!.stopped).toBe(true);
    expect(h.registered.size).toBe(0);
  });
});
