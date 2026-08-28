import { EventEmitter } from "node:events";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { timerRegistry } from "../utils/timer-registry";
import {
  evaluateWatchedPresence,
  extractMeetingCode,
  isLikelyMeetingCode,
  isLiveMeetingUrl,
  ABSENCE_MISS_THRESHOLD,
  END_REPROMPT_COOLDOWN_MS,
  LEAVE_SIGNAL_CONFIRMATIONS,
  MeetingEndMissTracker,
  type MeetingEndedReason,
  type SourceMeetingContext,
  type WatchedMeeting,
} from "./meeting-end-detection";
import {
  evaluateGranolaEnd,
  type GranolaPowerState,
} from "./granola-end-policy";

const execFileAsync = promisify(execFile);

/** Same cadence as the pre-#115 detector that was stable in production. */
const POLL_INTERVAL_MS = 5000;
/** Active-tab / frontmost probes stay short; full tab dumps need more headroom. */
const SCRIPT_TIMEOUT_MS = 1800;
const TAB_ENUM_SCRIPT_TIMEOUT_MS = 4500;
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

/** Outcome of probing an app's windows/tabs for meeting presence. */
type SourceContextsProbe =
  | { ok: true; contexts: SourceMeetingContext[] }
  | { ok: false };

/** Raw script execution: empty stdout is success; timeout/error is failure. */
type ScriptProbeResult = { ok: true; value: string } | { ok: false };

export interface MeetingDetectorAudioSnapshot {
  lastSpeechAt: number | null;
  lastMicSpeechAt: number | null;
  lastSystemSpeechAt: number | null;
  hasHeardSpeech: boolean;
}

export interface MeetingDetectorOptions {
  /**
   * Granola-style call-audio snapshot from the live recording stream
   * (Screen Recording–backed system audio + mic).
   */
  getCallAudioSnapshot?: () => MeetingDetectorAudioSnapshot;
}

export class MeetingDetectorService extends EventEmitter<MeetingDetectorEvents> {
  private pollTimer: NodeJS.Timeout | null = null;
  private isPolling = false;
  private activeFingerprint: string | null = null;
  private emittedFingerprints = new Map<string, number>();
  private lastErrorAt = 0;
  private watchedMeeting: WatchedMeeting | null = null;
  private missTracker = new MeetingEndMissTracker(ABSENCE_MISS_THRESHOLD);
  private leaveTracker = new MeetingEndMissTracker(LEAVE_SIGNAL_CONFIRMATIONS);
  private endEmitInFlight = false;
  private started = false;
  private watchStartedAt = 0;
  private endCanceledUntil = 0;
  private powerState: GranolaPowerState = "awake";
  private readonly getCallAudioSnapshot:
    | (() => MeetingDetectorAudioSnapshot)
    | null;

  constructor(options: MeetingDetectorOptions = {}) {
    super();
    this.getCallAudioSnapshot = options.getCallAudioSnapshot ?? null;
  }

  start(): void {
    if (!["darwin", "win32"].includes(process.platform) || this.started) {
      return;
    }

    this.started = true;
    this.schedulePollTimer();
    void this.poll();
  }

  stop(): void {
    this.clearPollTimer();
    this.started = false;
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
      scheduledEnd: meeting.scheduledEnd ?? null,
    };
    this.missTracker = new MeetingEndMissTracker(ABSENCE_MISS_THRESHOLD);
    this.leaveTracker = new MeetingEndMissTracker(LEAVE_SIGNAL_CONFIRMATIONS);
    this.endEmitInFlight = false;
    this.watchStartedAt = Date.now();
    this.endCanceledUntil = 0;
    this.powerState = "awake";

    if (DEBUG_MEETING_DETECTOR) {
      console.log("[MeetingDetector] Watching meeting:", this.watchedMeeting);
    }
  }

  /** Patch watched metadata without resetting grace or end-in-flight. */
  updateWatchedMeeting(patch: Partial<WatchedMeeting>): void {
    if (!this.watchedMeeting) {
      return;
    }
    this.watchedMeeting = { ...this.watchedMeeting, ...patch };
  }

  clearWatch(): void {
    this.watchedMeeting = null;
    this.missTracker = new MeetingEndMissTracker(ABSENCE_MISS_THRESHOLD);
    this.leaveTracker = new MeetingEndMissTracker(LEAVE_SIGNAL_CONFIRMATIONS);
    this.endEmitInFlight = false;
    this.watchStartedAt = 0;
    this.endCanceledUntil = 0;
    this.powerState = "awake";
  }

  /** Keep watching after soft-cancel; cooldown so the popup cannot loop. */
  acknowledgeEndCanceled(): void {
    this.missTracker.reset();
    this.leaveTracker.reset();
    this.endEmitInFlight = false;
    this.endCanceledUntil = Date.now() + END_REPROMPT_COOLDOWN_MS;
  }

  /** Granola: computer sleep ends transcription. */
  notifySystemSleeping(): void {
    this.powerState = "sleeping";
    if (!this.watchedMeeting || this.endEmitInFlight) {
      return;
    }
    this.emitMeetingEnded(this.watchedMeeting, "sleep");
  }

  notifySystemAwake(): void {
    this.powerState = "awake";
  }

  private schedulePollTimer(): void {
    this.clearPollTimer();
    if (!this.started) {
      return;
    }
    this.pollTimer = timerRegistry.setInterval(() => {
      void this.poll();
    }, POLL_INTERVAL_MS);
  }

  private clearPollTimer(): void {
    if (this.pollTimer) {
      timerRegistry.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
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
        // While watching an active recording, skip join discovery so title
        // churn cannot re-prompt a "new meeting" mid-call.
        return;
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
    const probe = await this.probeSourceAppContexts(watched.appName);
            if (probe.ok && probe.contexts.length === 0 && this.isSupportedBrowser(watched.appName)) {
      // Chrome/Safari reporting zero tabs is a probe miss, not "left the call".
      if (DEBUG_MEETING_DETECTOR) {
        console.log(
          "[MeetingDetector] Treating empty browser tab dump as failed probe"
        );
      }
      this.evaluateAndMaybeEnd(watched, { kind: "present" }, {
        skipTrackerUpdate: true,
      });
      return;
    }
    if (!probe.ok) {
      // Script timeout/failure is not evidence the meeting ended.
      if (DEBUG_MEETING_DETECTOR) {
        console.log(
          "[MeetingDetector] Ignoring failed presence probe for watched meeting"
        );
      }
      // Keep trackers stable on probe failure; still allow silence/sleep ends.
      this.evaluateAndMaybeEnd(watched, { kind: "present" }, {
        skipTrackerUpdate: true,
      });
      return;
    }

    const presence = evaluateWatchedPresence(
      probe.contexts,
      watched,
      NATIVE_MEETING_APPS
    );

    if (DEBUG_MEETING_DETECTOR) {
      console.log("[MeetingDetector] Watched presence:", {
        watched,
        contexts: probe.contexts,
        presence,
        misses: this.missTracker.getMissCount(),
        leaveConfirms: this.leaveTracker.getMissCount(),
      });
    }

    this.evaluateAndMaybeEnd(watched, presence);
  }

  private evaluateAndMaybeEnd(
    watched: WatchedMeeting,
    presence: ReturnType<typeof evaluateWatchedPresence>,
    options: { skipTrackerUpdate?: boolean } = {}
  ): void {
    if (!options.skipTrackerUpdate) {
      if (presence.kind === "present") {
        this.missTracker.recordHit();
        this.leaveTracker.recordHit();
      } else if (presence.kind === "left_signal") {
        this.missTracker.recordHit();
        this.leaveTracker.recordMiss();
      } else {
        this.leaveTracker.recordHit();
        this.missTracker.recordMiss();
      }
    }

    if (this.endCanceledUntil > 0 && Date.now() < this.endCanceledUntil) {
      return;
    }

    const audio = this.readCallAudioSnapshot();
    const decision = evaluateGranolaEnd({
      presence,
      now: Date.now(),
      watchStartedAt: this.watchStartedAt,
      lastSpeechAt: audio.lastSpeechAt,
      lastMicSpeechAt: audio.lastMicSpeechAt,
      lastSystemSpeechAt: audio.lastSystemSpeechAt,
      powerState: this.powerState,
    });

    if (DEBUG_MEETING_DETECTOR) {
      console.log("[MeetingDetector] Granola end decision:", decision);
    }

    if (decision.action === "end") {
      this.emitMeetingEnded(watched, decision.reason);
    }
  }

  private readCallAudioSnapshot(): MeetingDetectorAudioSnapshot {
    try {
      return (
        this.getCallAudioSnapshot?.() ?? {
          lastSpeechAt: null,
          lastMicSpeechAt: null,
          lastSystemSpeechAt: null,
          hasHeardSpeech: false,
        }
      );
    } catch (error) {
      if (DEBUG_MEETING_DETECTOR) {
        console.warn(
          "[MeetingDetector] getCallAudioSnapshot failed:",
          error instanceof Error ? error.message : error
        );
      }
      return {
        lastSpeechAt: null,
        lastMicSpeechAt: null,
        lastSystemSpeechAt: null,
        hasHeardSpeech: false,
      };
    }
  }

  private emitMeetingEnded(
    watched: WatchedMeeting,
    reason: MeetingEndedReason
  ): void {
    if (this.endEmitInFlight) return;
    this.endEmitInFlight = true;
    this.missTracker.reset();
    this.leaveTracker.reset();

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

  private async probeSourceAppContexts(
    appName: string
  ): Promise<SourceContextsProbe> {
    if (process.platform === "win32") {
      return this.probeWindowsAppContexts(appName);
    }

    if (CHROMIUM_BROWSERS.has(appName)) {
      return this.probeChromiumTabContexts(appName);
    }

    if (appName === "Safari") {
      return this.probeSafariTabContexts();
    }

    // Zen (Firefox-family) and native meeting apps: window titles only.
    return this.probeNativeAppWindowContexts(appName);
  }

  private async getFrontmostContext(): Promise<FrontmostContext | null> {
    if (process.platform === "win32") {
      return this.getWindowsFrontmostContext();
    }

    const appAndTitleResult = await this.runAppleScript(`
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

    if (!appAndTitleResult.ok || !appAndTitleResult.value) {
      return null;
    }

    const [appNameRaw, windowTitleRaw] = appAndTitleResult.value.split("||");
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
    const result = await this.runAppleScript(`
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

    if (!result.ok) {
      return null;
    }
    const trimmed = result.value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private async getSafariActiveTabUrl(): Promise<string | null> {
    const result = await this.runAppleScript(`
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

    if (!result.ok) {
      return null;
    }
    const trimmed = result.value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private async probeChromiumTabContexts(
    appName: string
  ): Promise<SourceContextsProbe> {
    const result = await this.runAppleScript(
      `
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
`,
      TAB_ENUM_SCRIPT_TIMEOUT_MS
    );

    if (!result.ok) {
      return { ok: false };
    }

    return { ok: true, contexts: this.parseTitleUrlLines(result.value, "|||") };
  }

  private async probeSafariTabContexts(): Promise<SourceContextsProbe> {
    const result = await this.runAppleScript(
      `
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
`,
      TAB_ENUM_SCRIPT_TIMEOUT_MS
    );

    if (!result.ok) {
      return { ok: false };
    }

    return { ok: true, contexts: this.parseTitleUrlLines(result.value, "|||") };
  }

  private async probeNativeAppWindowContexts(
    appName: string
  ): Promise<SourceContextsProbe> {
    const processCandidates =
      appName === "Zen" ? ["Zen", "zen", "Zen Browser"] : [appName];

    let sawSuccessfulProbe = false;

    for (const processName of processCandidates) {
      const result = await this.runAppleScript(`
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

      if (!result.ok) {
        continue;
      }

      sawSuccessfulProbe = true;
      const contexts = result.value
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .map((windowTitle) => ({ windowTitle, meetingUrl: null }));

      if (contexts.length > 0) {
        return { ok: true, contexts };
      }
    }

    return sawSuccessfulProbe ? { ok: true, contexts: [] } : { ok: false };
  }

  private async probeWindowsAppContexts(
    appName: string
  ): Promise<SourceContextsProbe> {
    const processNames = [...(WINDOWS_APP_TO_PROCESS.get(appName) ?? [])];
    if (processNames.length === 0) {
      processNames.push(appName.toLowerCase().replace(/\s+/g, ""));
    }

    const result = await this.runWindowsProcessWindowsQuery(processNames);
    if (!result.ok) {
      return { ok: false };
    }

    const contexts = result.value
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((windowTitle) => ({ windowTitle, meetingUrl: null }));

    return { ok: true, contexts };
  }

  private parseTitleUrlLines(
    raw: string,
    separator: string
  ): SourceMeetingContext[] {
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

  private async runAppleScript(
    script: string,
    timeoutMs: number = SCRIPT_TIMEOUT_MS
  ): Promise<ScriptProbeResult> {
    if (process.platform !== "darwin") {
      return { ok: false };
    }

    try {
      const { stdout } = await execFileAsync("osascript", ["-e", script], {
        timeout: timeoutMs,
      });
      return { ok: true, value: stdout.trim() };
    } catch {
      return { ok: false };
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
  ): Promise<ScriptProbeResult> {
    if (process.platform !== "win32" || processNames.length === 0) {
      return { ok: false };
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
        { timeout: TAB_ENUM_SCRIPT_TIMEOUT_MS }
      );
      return { ok: true, value: stdout.trim() };
    } catch {
      return { ok: false };
    }
  }
}
