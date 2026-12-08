import { clipboard } from "electron";
import { snapshotClipboard } from "../dictation/clipboard-snapshot";
import { postCommandV } from "../dictation/post-command-v";
import { notchService } from "../notch/notch-service";
import { MacControl } from "./executor";
import { runAppleScript, runShortcut } from "./system";

/** Flow's Mac control in the app: the notch helper, Electron's clipboard, ⌘V and the system CLIs. */
export function createMacControl(): MacControl {
  return new MacControl({
    helper: (op, args, timeoutMs) => notchService.ax(op, args, timeoutMs),
    clipboard: {
      readText: () => clipboard.readText(),
      writeText: (text) => clipboard.writeText(text),
      // Text, HTML, RTF and an image come back after a paste, not just text.
      save: () => snapshotClipboard(clipboard),
      restore: (saved) => clipboard.write(saved as Electron.Data),
    },
    pasteKeystroke: () => postCommandV(),
    appleScript: runAppleScript,
    shortcut: runShortcut,
    log: (line) => console.log(`[MacControl] ${line}`),
  });
}
