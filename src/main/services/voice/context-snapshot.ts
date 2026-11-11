import { execFile } from "node:child_process";
import type { VoiceTurnContext } from "../../../shared/voice-agent";
import { loadWinUser32, type WinUser32 } from "../dictation/win-user32";

const OWN_APP_NAME = "Collabute";

/**
 * Name of the app in front when the user spoke. Uses lsappinfo on macOS and
 * the foreground window's process on Windows; neither needs a permission.
 * Window titles and selected text come later via AX.
 */
export function captureVoiceContext(): Promise<VoiceTurnContext> {
  if (process.platform === "win32") {
    return Promise.resolve(captureWindowsVoiceContext());
  }
  if (process.platform !== "darwin") return Promise.resolve({});
  return new Promise((resolve) => {
    execFile(
      "/bin/sh",
      ["-c", 'lsappinfo info -only name "$(lsappinfo front)"'],
      { timeout: 500 },
      (error, stdout) => {
        if (error) return resolve({});
        const appName = parseLsappinfoName(stdout);
        resolve(appName && appName !== OWN_APP_NAME ? { appName } : {});
      }
    );
  });
}

/** `"Mail" ASN:0x0-0x34034: …` (or `"LSDisplayName"="Mail"`) → `Mail`. */
export function parseLsappinfoName(output: string): string | undefined {
  const match =
    output.match(/^\s*"([^"]+)"\s+ASN:/m) ??
    output.match(/"LSDisplayName"\s*=\s*"([^"]+)"/i);
  return match?.[1]?.trim() || undefined;
}

/**
 * GetForegroundWindow → GetWindowThreadProcessId → QueryFullProcessImageNameW.
 * Same shape as macOS; `{}` on any failure or when Collabute itself is in
 * front (matched by its own pid too, so dev builds named electron.exe count).
 */
export function captureWindowsVoiceContext(
  native?: WinUser32 | null,
  ownPid: number = process.pid
): VoiceTurnContext {
  try {
    const user32 = native === undefined ? loadWinUser32() : native;
    const front = user32?.foregroundProcess();
    if (!front || front.pid === ownPid) return {};
    const exeName = appNameFromImagePath(front.imagePath);
    if (!exeName || exeName.toLowerCase() === OWN_APP_NAME.toLowerCase()) {
      return {};
    }
    return { appName: friendlyWindowsAppName(exeName) };
  } catch {
    return {};
  }
}

/** `C:\Program Files\Slack\slack.exe` → `slack`. */
export function appNameFromImagePath(imagePath: string): string | undefined {
  const file = imagePath.split(/[\\/]/).pop()?.trim() ?? "";
  const name = file.replace(/\.exe$/i, "").trim();
  return name || undefined;
}

/**
 * What people call common Windows apps, by exe name (lower case). Flow
 * hears and says the app's name, and "winword" or "msedge" isn't one.
 */
const WINDOWS_APP_NAMES: Readonly<Record<string, string>> = {
  chrome: "Google Chrome",
  msedge: "Microsoft Edge",
  firefox: "Firefox",
  brave: "Brave",
  opera: "Opera",
  arc: "Arc",
  notepad: "Notepad",
  winword: "Microsoft Word",
  excel: "Microsoft Excel",
  powerpnt: "Microsoft PowerPoint",
  outlook: "Outlook",
  olk: "Outlook",
  onenote: "OneNote",
  teams: "Microsoft Teams",
  "ms-teams": "Microsoft Teams",
  code: "Visual Studio Code",
  cursor: "Cursor",
  explorer: "File Explorer",
  windowsterminal: "Windows Terminal",
  cmd: "Command Prompt",
  powershell: "PowerShell",
  pwsh: "PowerShell",
  slack: "Slack",
  discord: "Discord",
  zoom: "Zoom",
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  notion: "Notion",
  figma: "Figma",
  linear: "Linear",
  spotify: "Spotify",
};

/** `winword` → `Microsoft Word`; an unknown exe keeps its name, capitalised. */
export function friendlyWindowsAppName(exeName: string): string {
  const known = WINDOWS_APP_NAMES[exeName.toLowerCase()];
  if (known) return known;
  return exeName.charAt(0).toUpperCase() + exeName.slice(1);
}
