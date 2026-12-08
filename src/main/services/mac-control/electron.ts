import { notchService } from "../notch/notch-service";
import { setMacControlProbe } from "./availability";
import { MacControl } from "./executor";
import { runAppleScript, runShortcut } from "./system";

/** Flow's Mac control in the app: the notch helper and the system CLIs. */
export function createMacControl(): MacControl {
  // Requests tell the server Flow can use this Mac while the notch helper runs.
  setMacControlProbe(() => notchService.isAvailable());
  return new MacControl({
    helper: (op, args, timeoutMs) => notchService.ax(op, args, timeoutMs),
    appleScript: runAppleScript,
    shortcut: runShortcut,
    log: (line) => console.log(`[MacControl] ${line}`),
  });
}
