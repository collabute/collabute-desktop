import { EventEmitter } from "node:events";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { timerRegistry } from "../utils/timer-registry";

const execFileAsync = promisify(execFile);

const POLL_INTERVAL_MS = 5000;
const SCRIPT_TIMEOUT_MS = 1800;
const EMIT_COOLDOWN_MS = 20 * 60 * 1000;
const DEBUG_MEETING_DETECTOR =
  process.env.COLLABUTE_MEETING_DETECTOR_DEBUG === "1";

const CHROMIUM_BROWSERS = new Set([
  "Google Chrome",
  "Helium",
  "Brave Browser",
  "Microsoft Edge",
  "Arc",
  "Vivaldi",
  "Opera",
]);

const WINDOWS_PROCESS_NAMES = new Map<string, string>([
  ["chrome", "Google Chrome"],
  ["msedge", "Microsoft Edge"],
  ["brave", "Brave Browser"],
  ["vivaldi", "Vivaldi"],
  ["opera", "Opera"],
  ["slack", "Slack"],
  ["teams", "Microsoft Teams"],
  ["ms-teams", "Microsoft Teams"],
  ["zoom", "zoom.us"],
  ["webex", "Webex"],
  ["discord", "Discord"],
]);

const NATIVE_MEETING_APPS = new Set([
  "zoom.us",
  "Microsoft Teams",
  "Webex",
  "Slack",
  "Discord",
]);

interface FrontmostContext {
  appName: string;
  windowTitle: string;
  meetingUrl: string | null;
}

export interface MeetingDetectedEvent {
  id: string;
  title: string;
  meetingUrl: string | null;
  appName: string;
}

type MeetingDetectorEvents = {
  meetingDetected: [MeetingDetectedEvent];
  error: [Error];
};

export class MeetingDetectorService extends EventEmitter<MeetingDetectorEvents> {
  private pollTimer: NodeJS.Timeout | null = null;
  private isPolling = false;
  private activeFingerprint: string | null = null;
  private emittedFingerprints = new Map<string, number>();
  private lastErrorAt = 0;

  start(): void {
    if (!["darwin", "win32"].includes(process.platform) || this.pollTimer) {
      return;
    }

    this.pollTimer = timerRegistry.setInterval(() => {
      void this.poll();
    }, POLL_INTERVAL_MS);

    void this.poll();
  }

  stop(): void {
    if (this.pollTimer) {
      timerRegistry.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.isPolling = false;
    this.activeFingerprint = null;
    this.emittedFingerprints.clear();
  }

  private async poll(): Promise<void> {
    if (this.isPolling) return;
    this.isPolling = true;

    try {
      const context = await this.getFrontmostContext();
      const detection = context ? this.toMeetingDetection(context) : null;

      if (DEBUG_MEETING_DETECTOR && context) {
        console.log("[MeetingDetector] Foreground context:", {
          platform: process.platform,
          appName: context.appName,
          windowTitle: context.windowTitle,
          meetingUrl: context.meetingUrl,
        });
      }

      if (!detection) {
        this.activeFingerprint = null;
        return;
      }

      if (detection.id === this.activeFingerprint) {
        return;
      }
      this.activeFingerprint = detection.id;

      if (!this.shouldEmitFingerprint(detection.id)) {
        return;
      }

      this.emit("meetingDetected", detection);
    } catch (error) {
      const now = Date.now();
      if (now - this.lastErrorAt > 60_000) {
        this.lastErrorAt = now;
        this.emit(
          "error",
          error instanceof Error ? error : new Error(String(error))
        );
      }
    } finally {
      this.isPolling = false;
    }
  }

  private shouldEmitFingerprint(fingerprint: string): boolean {
    const now = Date.now();

    for (const [key, ts] of this.emittedFingerprints.entries()) {
      if (now - ts > EMIT_COOLDOWN_MS) {
        this.emittedFingerprints.delete(key);
      }
    }

    const lastEmittedAt = this.emittedFingerprints.get(fingerprint);
    if (lastEmittedAt && now - lastEmittedAt < EMIT_COOLDOWN_MS) {
      return false;
    }

    this.emittedFingerprints.set(fingerprint, now);
    return true;
  }

  private async getFrontmostContext(): Promise<FrontmostContext | null> {
    if (process.platform === "win32") {
      return this.getWindowsFrontmostContext();
    }

    const appAndTitleRaw = await this.runAppleScript(`
tell application "System Events"
  set frontProc to first process whose frontmost is true
  set appName to name of frontProc
  set windowTitle to ""
  try
    set windowTitle to name of front window of frontProc
  end try
  return appName & "||" & windowTitle
end tell
`);

    if (!appAndTitleRaw) {
      return null;
    }

    const [appNameRaw, windowTitleRaw] = appAndTitleRaw.split("||");
    const appName = (appNameRaw ?? "").trim();
    const windowTitle = (windowTitleRaw ?? "").trim();

    if (!appName) {
      return null;
    }

    let meetingUrl: string | null = null;
    if (CHROMIUM_BROWSERS.has(appName)) {
      meetingUrl = await this.getChromiumActiveTabUrl(appName);
    } else if (appName === "Safari") {
      meetingUrl = await this.getSafariActiveTabUrl();
    }

    return { appName, windowTitle, meetingUrl };
  }

  private async getWindowsFrontmostContext(): Promise<FrontmostContext | null> {
    const raw = await this.runWindowsForegroundWindowQuery();
    if (!raw) {
      return null;
    }

    const [processNameRaw, windowTitleRaw] = raw.split("||");
    const processName = (processNameRaw ?? "").trim().toLowerCase();
    const windowTitle = (windowTitleRaw ?? "").trim();

    if (!processName) {
      return null;
    }

    const appName =
      WINDOWS_PROCESS_NAMES.get(processName) ??
      (processName ? processName.charAt(0).toUpperCase() + processName.slice(1) : "");

    if (!appName) {
      return null;
    }

    return {
      appName,
      windowTitle,
      meetingUrl: null,
    };
  }

  private toMeetingDetection(
    context: FrontmostContext
  ): MeetingDetectedEvent | null {
    const title = this.normalizeTitle(context.windowTitle, context.appName);
    const fingerprint = this.buildFingerprint(context, title);

    const hasMeetingUrl =
      typeof context.meetingUrl === "string" &&
      this.isMeetingUrl(context.meetingUrl);
    const hasMeetingTitle = this.isMeetingTitle(context.windowTitle);
    const hasMeetingCode = this.isLikelyMeetingCode(context.windowTitle);
    const isMeetingApp = NATIVE_MEETING_APPS.has(context.appName);
    const isSupportedBrowser =
      context.appName === "Safari" || CHROMIUM_BROWSERS.has(context.appName);

    const isMeetingContext =
      hasMeetingUrl ||
      (isMeetingApp && (hasMeetingTitle || hasMeetingCode)) ||
      (isSupportedBrowser && (hasMeetingTitle || hasMeetingCode));

    if (DEBUG_MEETING_DETECTOR) {
      console.log("[MeetingDetector] Detection evaluation:", {
        appName: context.appName,
        windowTitle: context.windowTitle,
        meetingUrl: context.meetingUrl,
        normalizedTitle: title,
        fingerprint,
        hasMeetingUrl,
        hasMeetingTitle,
        hasMeetingCode,
        isMeetingApp,
        isSupportedBrowser,
        isMeetingContext,
      });
    }

    if (!isMeetingContext) {
      return null;
    }

    return {
      id: fingerprint,
      title,
      meetingUrl: hasMeetingUrl ? context.meetingUrl : null,
      appName: context.appName,
    };
  }

  private buildFingerprint(context: FrontmostContext, title: string): string {
    if (context.meetingUrl && this.isMeetingUrl(context.meetingUrl)) {
      return context.meetingUrl.toLowerCase().trim();
    }
    const meetingCode = this.extractMeetingCode(context.windowTitle);
    if (meetingCode) {
      return `${context.appName.toLowerCase()}::${meetingCode}`;
    }
    return `${context.appName.toLowerCase()}::${title.toLowerCase()}`;
  }

  private normalizeTitle(rawTitle: string, appName: string): string {
    const title = rawTitle.trim();
    if (!title) {
      return appName === "zoom.us" ? "Zoom meeting" : "Meeting";
    }

    const replacements: Array<[RegExp, string]> = [
      [/\s*[-|]\s*Google Meet$/i, ""],
      [/\s*[-|]\s*Google Chrome$/i, ""],
      [/\s*[-|]\s*Helium$/i, ""],
      [/\s*[-|]\s*Microsoft Edge$/i, ""],
      [/\s*[-|]\s*Brave$/i, ""],
      [/\s*[-|]\s*Vivaldi$/i, ""],
      [/\s*[-|]\s*Opera$/i, ""],
      [/\s*\|\s*Zoom$/i, ""],
      [/\s*[-|]\s*Microsoft Teams$/i, ""],
      [/\s*[-|]\s*Webex$/i, ""],
    ];

    let cleaned = title;
    for (const [pattern, value] of replacements) {
      cleaned = cleaned.replace(pattern, value).trim();
    }

    return cleaned || title;
  }

  private isMeetingUrl(url: string): boolean {
    const value = url.toLowerCase();

    const patterns = [
      /https?:\/\/meet\.google\.com\//,
      /https?:\/\/([a-z0-9-]+\.)?zoom\.us\/(j|w|wc)\//,
      /https?:\/\/teams\.microsoft\.com\/.*meetup-join/,
      /https?:\/\/([a-z0-9-]+\.)?webex\.com\/(meet|join)\//,
      /https?:\/\/([a-z0-9-]+\.)?slack\.com\/huddle/,
      /https?:\/\/discord\.com\/channels\//,
    ];

    return patterns.some((pattern) => pattern.test(value));
  }

  private isMeetingTitle(title: string): boolean {
    const value = title.toLowerCase();
    const patterns = [
      /google meet/,
      /\bzoom\b/,
      /microsoft teams/,
      /\bwebex\b/,
      /\bhuddle\b/,
      /\bmeet\b/,
      /\bcall with\b/,
      /\bin a call\b/,
      /\bvoice call\b/,
      /\bmeeting controls\b/,
    ];

    return patterns.some((pattern) => pattern.test(value));
  }

  private isLikelyMeetingCode(title: string): boolean {
    const value = title.trim().toLowerCase();
    if (!value) {
      return false;
    }

    const patterns = [
      /\b[a-z]{3}-[a-z]{4}-[a-z]{3}\b/,
      /\b[a-z]{3}-[a-z]{3}-[a-z]{4}\b/,
      /\bmeeting id[:\s]+\d{9,12}\b/,
    ];

    return patterns.some((pattern) => pattern.test(value));
  }

  private extractMeetingCode(title: string): string | null {
    const value = title.trim().toLowerCase();
    if (!value) {
      return null;
    }

    const code =
      value.match(/\b([a-z]{3}-[a-z]{4}-[a-z]{3})\b/)?.[1] ??
      value.match(/\b([a-z]{3}-[a-z]{3}-[a-z]{4})\b/)?.[1];

    return code ?? null;
  }

  private async getChromiumActiveTabUrl(
    appName: string
  ): Promise<string | null> {
    const url = await this.runAppleScript(`
tell application "${appName}"
  if (count of windows) is 0 then return ""
  try
    set tabUrl to URL of active tab of front window
    if tabUrl is missing value then return ""
    return tabUrl as text
  on error
    return ""
  end try
end tell
`);

    const trimmed = url?.trim() ?? "";
    return trimmed.length > 0 ? trimmed : null;
  }

  private async getSafariActiveTabUrl(): Promise<string | null> {
    const url = await this.runAppleScript(`
tell application "Safari"
  if (count of windows) is 0 then return ""
  try
    set tabUrl to URL of current tab of front window
    if tabUrl is missing value then return ""
    return tabUrl as text
  on error
    return ""
  end try
end tell
`);

    const trimmed = url?.trim() ?? "";
    return trimmed.length > 0 ? trimmed : null;
  }

  private async runAppleScript(script: string): Promise<string | null> {
    if (process.platform !== "darwin") {
      return null;
    }

    try {
      const { stdout } = await execFileAsync("osascript", ["-e", script], {
        timeout: SCRIPT_TIMEOUT_MS,
      });
      const value = stdout.trim();
      return value.length > 0 ? value : null;
    } catch {
      return null;
    }
  }

  private async runWindowsForegroundWindowQuery(): Promise<string | null> {
    if (process.platform !== "win32") {
      return null;
    }

    const script = `
$signature = @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class Win32 {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", SetLastError=true, CharSet=CharSet.Unicode)]
  public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll", SetLastError=true)]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
}
"@
Add-Type -TypeDefinition $signature | Out-Null
$hwnd = [Win32]::GetForegroundWindow()
if ($hwnd -eq [IntPtr]::Zero) { return }
$builder = New-Object System.Text.StringBuilder 2048
[void][Win32]::GetWindowText($hwnd, $builder, $builder.Capacity)
$title = $builder.ToString()
[uint32]$processId = 0
[void][Win32]::GetWindowThreadProcessId($hwnd, [ref]$processId)
$processName = ""
try {
  $proc = Get-Process -Id $processId -ErrorAction Stop
  $processName = $proc.ProcessName
} catch {}
Write-Output ("{0}||{1}" -f $processName, $title)
`;

    try {
      const { stdout } = await execFileAsync(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-ExecutionPolicy",
          "Bypass",
          "-Command",
          script,
        ],
        { timeout: SCRIPT_TIMEOUT_MS }
      );
      const value = stdout.trim();
      return value.length > 0 ? value : null;
    } catch {
      return null;
    }
  }
}
