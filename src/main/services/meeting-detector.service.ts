import { EventEmitter } from "node:events";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { timerRegistry } from "../utils/timer-registry";
import {
  evaluateWatchedPresence,
  extractMeetingCode,
  isLikelyMeetingCode,
  isLiveMeetingUrl,
  MeetingEndMissTracker,
  type MeetingEndedReason,
  type SourceMeetingContext,
  type WatchedMeeting,
} from "./meeting-end-detection";

const execFileAsync = promisify(execFile);

const POLL_INTERVAL_MS = 5000;
const SCRIPT_TIMEOUT_MS = 1800;
const EMIT_COOLDOWN_MS = 20 * 60 * 1000;
const DEBUG_MEETING_DETECTOR =
  process.env.COLLABUTE_MEETING_DETECTOR_DEBUG === "1";

const CHROMIUM_BROWSERS = new Set([
  "Google Chrome",
  "Helium",
  "Dia",
  "Brave Browser",
  "Microsoft Edge",
  "Arc",
  "Vivaldi",
  "Opera",
]);

/** Firefox-family browsers: title heuristics only (no Chromium tab URL scripting). */
const TITLE_ONLY_BROWSERS = new Set(["Zen", "Zen Browser"]);

const WINDOWS_PROCESS_NAMES = new Map<string, string>([
  ["chrome", "Google Chrome"],
  ["msedge", "Microsoft Edge"],
  ["brave", "Brave Browser"],
  ["vivaldi", "Vivaldi"],
  ["opera", "Opera"],
  ["helium", "Helium"],
  ["dia", "Dia"],
  ["zen", "Zen"],
  ["slack", "Slack"],
  ["teams", "Microsoft Teams"],
  ["ms-teams", "Microsoft Teams"],
  ["zoom", "zoom.us"],
  ["webex", "Webex"],
  ["discord", "Discord"],
]);

const WINDOWS_APP_TO_PROCESS = new Map<string, string[]>([
  ["Google Chrome", ["chrome"]],
  ["Helium", ["helium"]],
  ["Dia", ["dia"]],
  ["Zen", ["zen"]],
  ["Zen Browser", ["zen"]],
  ["Microsoft Edge", ["msedge"]],
  ["Brave Browser", ["brave"]],
  ["Vivaldi", ["vivaldi"]],
  ["Opera", ["opera"]],
  ["Slack", ["slack"]],
  ["Microsoft Teams", ["teams", "ms-teams"]],
  ["zoom.us", ["zoom"]],
  ["Webex", ["webex"]],
  ["Discord", ["discord"]],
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

export interface MeetingEndedEvent {
  id: string;
  title: string;
  meetingUrl: string | null;
  appName: string;
  reason: MeetingEndedReason;
}

type MeetingDetectorEvents = {
  meetingDetected: [MeetingDetectedEvent];
  meetingEnded: [MeetingEndedEvent];
  error: [Error];
};

export class MeetingDetectorService extends EventEmitter<MeetingDetectorEvents> {
  private pollTimer: NodeJS.Timeout | null = null;
  private isPolling = false;
  private activeFingerprint: string | null = null;
  private emittedFingerprints = new Map<string, number>();
  private lastErrorAt = 0;
  private watchedMeeting: WatchedMeeting | null = null;
  private missTracker = new MeetingEndMissTracker();
  private endEmitInFlight = false;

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
    this.clearWatch();
  }

  watchMeeting(meeting: WatchedMeeting): void {
    this.watchedMeeting = {
      id: meeting.id,
      title: meeting.title,
      meetingUrl: meeting.meetingUrl,
      appName: meeting.appName,
    };
    this.missTracker.reset();
    this.endEmitInFlight = false;

    if (DEBUG_MEETING_DETECTOR) {
      console.log("[MeetingDetector] Watching meeting:", this.watchedMeeting);
    }
  }

  clearWatch(): void {
    this.watchedMeeting = null;
    this.missTracker.reset();
    this.endEmitInFlight = false;
  }

  /** Keep watching after soft-cancel; reset absence streak so we don't re-fire immediately. */
  acknowledgeEndCanceled(): void {
    this.missTracker.reset();
    this.endEmitInFlight = false;
  }

  isWatching(): boolean {
    return this.watchedMeeting !== null;
  }

  getWatchedMeeting(): WatchedMeeting | null {
    return this.watchedMeeting ? { ...this.watchedMeeting } : null;
  }

  private async poll(): Promise<void> {
    if (this.isPolling) return;
    this.isPolling = true;

    try {
      if (this.watchedMeeting && !this.endEmitInFlight) {
        await this.pollWatchedMeeting(this.watchedMeeting);
      }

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

  private async pollWatchedMeeting(watched: WatchedMeeting): Promise<void> {
    const contexts = await this.getSourceAppContexts(watched.appName);
    const presence = evaluateWatchedPresence(
      contexts,
      watched,
      NATIVE_MEETING_APPS
    );

    if (DEBUG_MEETING_DETECTOR) {
      console.log("[MeetingDetector] Watched presence:", {
        watched,
        contexts,
        presence,
        misses: this.missTracker.getMissCount(),
      });
    }

    if (presence.kind === "present") {
      this.missTracker.recordHit();
      return;
    }

    if (presence.kind === "left_signal") {
      this.emitMeetingEnded(watched, "left_signal");
      return;
    }

    if (this.missTracker.recordMiss()) {
      this.emitMeetingEnded(watched, "absent");
    }
  }

  private emitMeetingEnded(
    watched: WatchedMeeting,
    reason: MeetingEndedReason
  ): void {
    if (this.endEmitInFlight) return;
    this.endEmitInFlight = true;
    this.missTracker.reset();

    const event: MeetingEndedEvent = {
      id: watched.id,
      title: watched.title,
      meetingUrl: watched.meetingUrl,
      appName: watched.appName,
      reason,
    };

    if (DEBUG_MEETING_DETECTOR) {
      console.log("[MeetingDetector] Meeting ended:", event);
    }

    this.emit("meetingEnded", event);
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

  private isSupportedBrowser(appName: string): boolean {
    return (
      appName === "Safari" ||
      CHROMIUM_BROWSERS.has(appName) ||
      TITLE_ONLY_BROWSERS.has(appName)
    );
  }

  private async getSourceAppContexts(
    appName: string
  ): Promise<SourceMeetingContext[]> {
    if (process.platform === "win32") {
      return this.getWindowsAppContexts(appName);
    }

    if (CHROMIUM_BROWSERS.has(appName)) {
      return this.getChromiumTabContexts(appName);
    }

    if (appName === "Safari") {
      return this.getSafariTabContexts();
    }

    // Zen (Firefox-family) and native meeting apps: window titles only.
    return this.getNativeAppWindowContexts(appName);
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
    const appName = this.normalizeAppName((appNameRaw ?? "").trim());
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

  private normalizeAppName(appName: string): string {
    const lower = appName.toLowerCase();
    if (lower === "zen" || lower === "zen browser") {
      return "Zen";
    }
    if (lower === "dia") {
      return "Dia";
    }
    if (lower === "helium") {
      return "Helium";
    }
    return appName;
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

    const appName = this.normalizeAppName(
      WINDOWS_PROCESS_NAMES.get(processName) ??
        (processName
          ? processName.charAt(0).toUpperCase() + processName.slice(1)
          : "")
    );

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
      isLiveMeetingUrl(context.meetingUrl);
    const hasMeetingTitle = this.isMeetingTitle(context.windowTitle);
    const hasMeetingCode = isLikelyMeetingCode(context.windowTitle);
    const isMeetingApp = NATIVE_MEETING_APPS.has(context.appName);
    const isSupportedBrowser = this.isSupportedBrowser(context.appName);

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
    if (context.meetingUrl && isLiveMeetingUrl(context.meetingUrl)) {
      return context.meetingUrl.toLowerCase().trim();
    }
    const meetingCode = extractMeetingCode(context.windowTitle);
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
      [/\s*[-|]\s*Dia$/i, ""],
      [/\s*[-|]\s*Zen Browser$/i, ""],
      [/\s*[-|]\s*Zen$/i, ""],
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

  private async getChromiumTabContexts(
    appName: string
  ): Promise<SourceMeetingContext[]> {
    const raw = await this.runAppleScript(`
tell application "${appName}"
  set output to ""
  if (count of windows) is 0 then return output
  repeat with w in windows
    try
      repeat with t in tabs of w
        try
          set tabTitle to title of t as text
          set tabUrl to ""
          try
            set tabUrl to URL of t as text
          end try
          set output to output & tabTitle & "|||" & tabUrl & linefeed
        end try
      end repeat
    end try
  end repeat
  return output
end tell
`);

    return this.parseTitleUrlLines(raw, "|||");
  }

  private async getSafariTabContexts(): Promise<SourceMeetingContext[]> {
    const raw = await this.runAppleScript(`
tell application "Safari"
  set output to ""
  if (count of windows) is 0 then return output
  repeat with w in windows
    try
      repeat with t in tabs of w
        try
          set tabTitle to name of t as text
          set tabUrl to ""
          try
            set tabUrl to URL of t as text
          end try
          set output to output & tabTitle & "|||" & tabUrl & linefeed
        end try
      end repeat
    end try
  end repeat
  return output
end tell
`);

    return this.parseTitleUrlLines(raw, "|||");
  }

  private async getNativeAppWindowContexts(
    appName: string
  ): Promise<SourceMeetingContext[]> {
    const processCandidates =
      appName === "Zen"
        ? ["Zen", "zen", "Zen Browser"]
        : [appName];

    for (const processName of processCandidates) {
      const raw = await this.runAppleScript(`
tell application "System Events"
  if not (exists process "${processName}") then return ""
  tell process "${processName}"
    set output to ""
    repeat with w in windows
      try
        set output to output & (name of w as text) & linefeed
      end try
    end repeat
    return output
  end tell
end tell
`);

      if (!raw) continue;

      return raw
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .map((windowTitle) => ({ windowTitle, meetingUrl: null }));
    }

    return [];
  }

  private async getWindowsAppContexts(
    appName: string
  ): Promise<SourceMeetingContext[]> {
    const processNames = [...(WINDOWS_APP_TO_PROCESS.get(appName) ?? [])];
    if (processNames.length === 0) {
      // Fall back to lowercase token of app name.
      processNames.push(appName.toLowerCase().replace(/\s+/g, ""));
    }

    const raw = await this.runWindowsProcessWindowsQuery(processNames);
    if (!raw) return [];

    return raw
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((windowTitle) => ({ windowTitle, meetingUrl: null }));
  }

  private parseTitleUrlLines(
    raw: string | null,
    separator: string
  ): SourceMeetingContext[] {
    if (!raw) return [];

    return raw
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => {
        const idx = line.indexOf(separator);
        if (idx < 0) {
          return { windowTitle: line, meetingUrl: null };
        }
        const windowTitle = line.slice(0, idx).trim();
        const meetingUrlRaw = line.slice(idx + separator.length).trim();
        return {
          windowTitle,
          meetingUrl: meetingUrlRaw.length > 0 ? meetingUrlRaw : null,
        };
      });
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

  private async runWindowsProcessWindowsQuery(
    processNames: string[]
  ): Promise<string | null> {
    if (process.platform !== "win32" || processNames.length === 0) {
      return null;
    }

    const namesLiteral = processNames
      .map((name) => `"${name.replace(/"/g, '`"')}"`)
      .join(",");

    const script = `
$targetNames = @(${namesLiteral}) | ForEach-Object { $_.ToLowerInvariant() }
$signature = @"
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Collections.Generic;
public static class Win32Enum {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll", SetLastError=true, CharSet=CharSet.Unicode)]
  public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll", SetLastError=true)]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
}
"@
Add-Type -TypeDefinition $signature | Out-Null
$titles = New-Object System.Collections.Generic.List[string]
$callback = [Win32Enum+EnumWindowsProc]{
  param([IntPtr]$hWnd, [IntPtr]$lParam)
  if (-not [Win32Enum]::IsWindowVisible($hWnd)) { return $true }
  $builder = New-Object System.Text.StringBuilder 2048
  [void][Win32Enum]::GetWindowText($hWnd, $builder, $builder.Capacity)
  $title = $builder.ToString()
  if ([string]::IsNullOrWhiteSpace($title)) { return $true }
  [uint32]$processId = 0
  [void][Win32Enum]::GetWindowThreadProcessId($hWnd, [ref]$processId)
  try {
    $proc = Get-Process -Id $processId -ErrorAction Stop
    if ($targetNames -contains $proc.ProcessName.ToLowerInvariant()) {
      $titles.Add($title) | Out-Null
    }
  } catch {}
  return $true
}
[void][Win32Enum]::EnumWindows($callback, [IntPtr]::Zero)
$titles | ForEach-Object { Write-Output $_ }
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
