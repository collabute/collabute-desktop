import { describe, expect, it } from "bun:test";
import { inputLayoutForArch } from "../src/main/services/dictation/win-input";
import {
  clickGesture,
  dragGesture,
  encodeMouseInputs,
  gestureOps,
  INPUT_MOUSE,
  MOUSE_GESTURE_SCRIPT,
  MOUSEEVENTF,
} from "./win-mouse-input";

const SCREEN = { width: 1024, height: 768 };

describe("encodeMouseInputs", () => {
  it("lays out INPUT/MOUSEINPUT as 64-bit Windows reads it (40 bytes)", () => {
    const layout = inputLayoutForArch("x64")!;
    const buffer = encodeMouseInputs(
      [
        { flags: MOUSEEVENTF.MOVE | MOUSEEVENTF.ABSOLUTE, at: { x: 1023, y: 0 } },
        { flags: MOUSEEVENTF.LEFTDOWN },
      ],
      layout,
      SCREEN
    );
    expect(buffer.length).toBe(80);
    expect(buffer.readUInt32LE(0)).toBe(INPUT_MOUSE);
    // The union starts at 8 (aligned to ULONG_PTR): dx, dy, mouseData, dwFlags.
    expect(buffer.readInt32LE(8)).toBe(65535);
    expect(buffer.readInt32LE(12)).toBe(0);
    expect(buffer.readUInt32LE(16)).toBe(0);
    expect(buffer.readUInt32LE(20)).toBe(0x8001);
    // time and dwExtraInfo stay 0.
    expect(buffer.readUInt32LE(24)).toBe(0);
    expect(buffer.readBigUInt64LE(32)).toBe(0n);
    expect(buffer.readUInt32LE(40 + 20)).toBe(MOUSEEVENTF.LEFTDOWN);
    expect(buffer.readInt32LE(40 + 8)).toBe(0);
  });

  it("lays it out for 32-bit Windows (28 bytes, union at 4)", () => {
    const layout = inputLayoutForArch("ia32")!;
    const buffer = encodeMouseInputs(
      [{ flags: MOUSEEVENTF.LEFTUP, at: { x: 0, y: 767 } }],
      layout,
      SCREEN
    );
    expect(buffer.length).toBe(28);
    expect(buffer.readInt32LE(8)).toBe(65535);
    expect(buffer.readUInt32LE(16)).toBe(MOUSEEVENTF.LEFTUP);
  });

  it("puts the middle of the screen in the middle of 0…65535", () => {
    const buffer = encodeMouseInputs(
      [{ flags: MOUSEEVENTF.MOVE | MOUSEEVENTF.ABSOLUTE, at: { x: 512, y: 384 } }],
      inputLayoutForArch("x64")!,
      SCREEN
    );
    expect(Math.abs(buffer.readInt32LE(8) - 32768)).toBeLessThan(40);
    expect(Math.abs(buffer.readInt32LE(12) - 32768)).toBeLessThan(50);
  });
});

describe("gestures sent from outside the app", () => {
  it("presses, moves in steps with pauses, then lets go", () => {
    const ops = gestureOps(dragGesture({ x: 0, y: 0 }, { x: 1023, y: 767 }, 2), SCREEN);
    expect(ops).toBe(
      "m:0,0;w:150;d;w:250;m:32800,32810;w:30;m:65535,65535;w:30;w:250;u;w:200"
    );
  });

  it("holds a click long enough for a title-bar button to see it", () => {
    expect(gestureOps(clickGesture({ x: 1023, y: 0 }), SCREEN)).toBe(
      "m:65535,0;w:200;d;w:120;u;w:200"
    );
  });

  it("plays each op the script knows, as SendInput mouse events", () => {
    for (const op of ['op.StartsWith("w:")', 'op.StartsWith("m:")', 'op == "d"', 'op == "u"']) {
      expect(MOUSE_GESTURE_SCRIPT).toContain(op);
    }
    expect(MOUSE_GESTURE_SCRIPT).toContain("input.mi.dwFlags = 0x8001");
    expect(MOUSE_GESTURE_SCRIPT).toContain("static extern uint SendInput");
  });
});
