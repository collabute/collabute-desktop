/**
 * SendInput mouse events for the Windows smoke tests
 * (scripts/windows-main-window-smoke.ts). Pure: tested on any OS in
 * win-mouse-input.test.ts.
 */
import type { WinInputLayout } from "../src/main/services/dictation/win-input";

export const INPUT_MOUSE = 0;

export const MOUSEEVENTF = {
  MOVE: 0x0001,
  LEFTDOWN: 0x0002,
  LEFTUP: 0x0004,
  ABSOLUTE: 0x8000,
} as const;

export interface Point {
  x: number;
  y: number;
}

export interface MouseEvent {
  flags: number;
  /** Physical screen pixels; ignored unless flags has ABSOLUTE. */
  at?: Point;
}

/**
 * `INPUT[]` with MOUSEINPUT members. MOUSEINPUT starts where KEYBDINPUT does
 * (layout.ki): LONG dx, LONG dy, DWORD mouseData, DWORD dwFlags, DWORD time,
 * then ULONG_PTR dwExtraInfo (left 0).
 */
export function encodeMouseInputs(
  events: readonly MouseEvent[],
  layout: WinInputLayout,
  screen: { width: number; height: number }
): Buffer {
  const buffer = Buffer.alloc(layout.size * events.length);
  events.forEach((event, index) => {
    const base = index * layout.size;
    buffer.writeUInt32LE(INPUT_MOUSE, base + layout.type);
    const mi = base + layout.ki;
    if (event.at) {
      // Absolute coordinates are 0…65535 across the primary monitor.
      buffer.writeInt32LE(
        Math.round((event.at.x * 65535) / Math.max(1, screen.width - 1)),
        mi
      );
      buffer.writeInt32LE(
        Math.round((event.at.y * 65535) / Math.max(1, screen.height - 1)),
        mi + 4
      );
    }
    buffer.writeUInt32LE(event.flags, mi + 12);
  });
  return buffer;
}

/** Screen pixels → SendInput's absolute 0…65535 across the primary monitor. */
export function toAbsolute(
  point: Point,
  screen: { width: number; height: number }
): { dx: number; dy: number } {
  return {
    dx: Math.round((point.x * 65535) / Math.max(1, screen.width - 1)),
    dy: Math.round((point.y * 65535) / Math.max(1, screen.height - 1)),
  };
}

/** One step of a gesture sent from outside the app (MOUSE_GESTURE_SCRIPT). */
export type GestureStep =
  | { move: Point }
  | { down: true }
  | { up: true }
  | { waitMs: number };

/**
 * A press, held while the pointer moves to `to` in `steps` steps, and a
 * release, with pauses as a hand makes them. A title-bar drag runs Windows'
 * modal move loop, which checks the button's real state: sent all at once
 * the button is already up when it looks, and the window doesn't move.
 */
export function dragGesture(from: Point, to: Point, steps = 12): GestureStep[] {
  const moves: GestureStep[] = [];
  for (let i = 1; i <= steps; i += 1) {
    moves.push(
      {
        move: {
          x: Math.round(from.x + ((to.x - from.x) * i) / steps),
          y: Math.round(from.y + ((to.y - from.y) * i) / steps),
        },
      },
      { waitMs: 30 }
    );
  }
  return [
    { move: from },
    { waitMs: 150 },
    { down: true },
    { waitMs: 250 },
    ...moves,
    { waitMs: 250 },
    { up: true },
    { waitMs: 200 },
  ];
}

export function clickGesture(at: Point): GestureStep[] {
  return [
    { move: at },
    { waitMs: 200 },
    { down: true },
    { waitMs: 120 },
    { up: true },
    { waitMs: 200 },
  ];
}

/** The gesture as MOUSE_GESTURE_SCRIPT's -Ops: "m:dx,dy;d;w:ms;u". */
export function gestureOps(
  steps: readonly GestureStep[],
  screen: { width: number; height: number }
): string {
  return steps
    .map((step) => {
      if ("move" in step) {
        const { dx, dy } = toAbsolute(step.move, screen);
        return `m:${dx},${dy}`;
      }
      if ("down" in step) return "d";
      if ("up" in step) return "u";
      return `w:${Math.max(0, Math.round(step.waitMs))}`;
    })
    .join(";");
}

/**
 * PowerShell that plays -Ops with SendInput, one event at a time with real
 * pauses, from its own process: the app's main thread can sit in Windows'
 * move or size loop while the gesture goes on.
 */
export const MOUSE_GESTURE_SCRIPT = String.raw`
param([Parameter(Mandatory = $true)][string]$Ops)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Threading;
public static class SmokeMouse {
  [StructLayout(LayoutKind.Sequential)]
  public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)]
  public struct INPUT { public uint type; public MOUSEINPUT mi; }
  [DllImport("user32.dll", SetLastError = true)]
  static extern uint SendInput(uint count, INPUT[] inputs, int size);
  public static string Run(string ops) {
    int sent = 0;
    foreach (string raw in ops.Split(';')) {
      string op = raw.Trim();
      if (op.Length == 0) continue;
      if (op.StartsWith("w:")) { Thread.Sleep(int.Parse(op.Substring(2))); continue; }
      INPUT input = new INPUT();
      input.type = 0;
      if (op.StartsWith("m:")) {
        string[] xy = op.Substring(2).Split(',');
        input.mi.dx = int.Parse(xy[0]);
        input.mi.dy = int.Parse(xy[1]);
        input.mi.dwFlags = 0x8001;
      } else if (op == "d") {
        input.mi.dwFlags = 0x0002;
      } else if (op == "u") {
        input.mi.dwFlags = 0x0004;
      } else {
        throw new ArgumentException("unknown op " + op);
      }
      if (SendInput(1, new INPUT[] { input }, Marshal.SizeOf(typeof(INPUT))) != 1)
        throw new Exception("SendInput failed: " + Marshal.GetLastWin32Error());
      sent++;
    }
    return "SendInput: " + sent + " events, INPUT is " + Marshal.SizeOf(typeof(INPUT)) + " bytes";
  }
}
"@
[SmokeMouse]::Run($Ops)
`;
