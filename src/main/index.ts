import {
  app,
  BrowserWindow,
  screen,
  shell,
  nativeImage,
  nativeTheme,
  session,
  protocol,
  net,
  Menu,
} from "electron";
import { pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";
import { registerIpcHandlers } from "./ipc/handlers";
import { PermissionsService } from "./services/permissions";
import { StorageService } from "./services/storage";
import { RecordingService } from "./services/recording";
import { SpeechInputService } from "./services/speech-input";
import { AuthService } from "./services/auth";
import { NotificationService } from "./services/notification.service";
import { UserNotificationClient } from "./services/websocket/user-notification-client";
import { NetworkMonitor } from "./services/network-monitor";
import { MeetingDetectorService } from "./services/meeting-detector.service";
import { TrayManager } from "./tray/tray-manager";
import { updaterService } from "./services/updater";
import {
  IPC_CHANNELS,
  type CalendarEvent,
  type CalendarEventReminder,
  type MeetingDetectedPromptPayload,
  type RecordingState,
  type ThemeMode,
  type UiPreferences,
} from "../shared/types";
import { ipcHandlerRegistry } from "./utils/ipc-handler-registry";
import { timerRegistry } from "./utils/timer-registry";
import { ipcBroadcaster } from "./utils/ipc-broadcaster";
import { mainProcessMonitor } from "./utils/performance-monitor";
import { posthogLogger } from "./services/posthog-logger";

const debugElectron =
  process.env.DEBUG_ELECTRON === "1" ||
  process.argv.includes("--debug-electron");

app.commandLine.appendSwitch("disable-gpu-sandbox");
app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("disable-software-rasterizer");
if (debugElectron) {
  app.commandLine.appendSwitch("enable-logging");
}

if (process.platform === "win32") {
  app.setAppUserModelId("com.collabute.desktop");
}

app.setName("Collabute");

// Register custom protocol BEFORE app.ready so the renderer can load via a proper
// origin instead of file:// (which breaks ES module scripts in packaged Electron apps).
protocol.registerSchemesAsPrivileged([
  {
    scheme: "collabute-app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string;
declare const MAIN_WINDOW_VITE_NAME: string;
declare const MAIN_WINDOW_VITE_BUNDLE_DIR: string;

class CollabuteApp {
  private static readonly UI_PREFERENCES_KEY = "ui_preferences";
  private static readonly DEFAULT_UI_PREFERENCES: UiPreferences = {
    recordingPillEnabled: true,
    recordingPillPosition: null,
    meetingDetailSplitNotesTranscript: false,
  };

  private mainWindow: BrowserWindow | null = null;
  private recordingPillWindow: BrowserWindow | null = null;
  private meetingPromptWindow: BrowserWindow | null = null;
  private trayManager: TrayManager | null = null;
  private permissionsService: PermissionsService;
  private storageService: StorageService;
  private recordingService: RecordingService;
  private speechInputService: SpeechInputService;
  private authService: AuthService;
  private notificationService: NotificationService;
  private userNotificationClient: UserNotificationClient;
  private meetingDetector: MeetingDetectorService;
  private networkMonitor: NetworkMonitor;
  private uiPreferences: UiPreferences;
  private recordingPillDismissed = false;
  private previousRecordingStatus: RecordingState["status"] = "idle";
  private promptedMeetingEventIds = new Set<string>();
  private meetingSoonResetTimer: NodeJS.Timeout | null = null;
  private meetingPromptAutoHideTimer: NodeJS.Timeout | null = null;
  private pendingMeetingPrompt: MeetingDetectedPromptPayload | null = null;
  private isQuitting = false;
  private logStream: fs.WriteStream | null = null;

  constructor() {
    this.permissionsService = new PermissionsService();
    this.storageService = new StorageService();
    this.recordingService = new RecordingService();
    this.authService = new AuthService(this.storageService);
    this.notificationService = new NotificationService(this.storageService);
    this.userNotificationClient = new UserNotificationClient();
    this.meetingDetector = new MeetingDetectorService();
    this.networkMonitor = new NetworkMonitor();
    this.speechInputService = new SpeechInputService(
      this.permissionsService,
      this.storageService,
      this.authService,
      this.recordingService,
      this.networkMonitor
    );
    this.uiPreferences = this.loadUiPreferences();

    // Global error handlers for main process
    process.on("unhandledRejection", (reason) => {
      const error =
        reason instanceof Error ? reason : new Error(String(reason));
      const message = error.message.toLowerCase();
      const isNetworkError =
        message.includes("failed to fetch") ||
        message.includes("network") ||
        message.includes("connection");

      if (isNetworkError) {
        console.warn("[Main] Suppressed network rejection:", error.message);
        return;
      }

      console.error("[Main] Unhandled promise rejection:", error);
      // Capture in PostHog for error tracking (if initialized)
      posthogLogger.captureException(error, "error", {
        component: "main",
        action: "unhandled_promise_rejection",
      });
    });

    process.on("uncaughtException", (error) => {
      console.error("[Main] Uncaught exception:", error);
      // Capture fatal error in PostHog (if initialized)
      posthogLogger.captureFatalError(error, {
        component: "main",
        action: "uncaught_exception",
      });
    });

    this.notificationService.on("notification-clicked", (data) => {
      if (data.type === "meeting-reminder" && data.meetingUrl) {
        shell.openExternal(data.meetingUrl);
        this.maybePromptRecordingAfterJoin({
          eventId: data.eventId,
          title: data.title,
          meetingUrl: data.meetingUrl,
        });
      }

      if (data.type === "meeting-recording-start") {
        void this.startRecordingFromMeetingPrompt({
          eventId: data.eventId,
          title: data.title,
          meetingUrl: data.meetingUrl,
        });
      }

      // Handle transcript ready click - send to renderer for navigation
      if (data.type === "transcript-ready" && data.meetingId) {
        if (this.mainWindow) {
          this.mainWindow.webContents.send(IPC_CHANNELS.NOTIFICATION_CLICKED, {
            type: "transcript-ready",
            meetingId: data.meetingId,
          });
        }
      }
    });

    this.notificationService.on("notification-event", (data) => {
      if (!this.mainWindow) {
        return;
      }
      this.mainWindow.webContents.send(IPC_CHANNELS.NOTIFICATION_EVENT, data);
    });

    this.userNotificationClient.on("calendarReminder", (reminder) => {
      void this.notificationService.showMeetingReminder(reminder);
      if (reminder.reminderType === "10min") {
        this.setMeetingSoonTrayState(reminder.title, reminder.minutesUntil);
      }
      if (reminder.reminderType === "1min") {
        this.maybePromptMeetingRecording(reminder);
      }
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.CALENDAR_EVENT_REMINDER,
          reminder
        );
      }
    });

    this.userNotificationClient.on("calendarWatchSyncStarted", (event) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.CALENDAR_WATCH_SYNC_STARTED,
          event
        );
      }
    });

    this.userNotificationClient.on("calendarWatchSyncCompleted", (event) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.CALENDAR_WATCH_SYNC_COMPLETED,
          event
        );
      }
    });

    // Handle meeting status changes (e.g., transcript ready)
    this.userNotificationClient.on("meetingStatusChanged", (event) => {
      // Only notify when meeting transitions to COMPLETED (transcript ready)
      if (
        event.newStatus === "COMPLETED" &&
        event.previousStatus === "PROCESSING"
      ) {
        this.notificationService.showTranscriptReady(
          event.meetingId,
          event.title
        );

        // Broadcast to renderer for UI updates (include AI-generated title)
        if (this.mainWindow) {
          this.mainWindow.webContents.send(
            IPC_CHANNELS.TRANSCRIPTION_COMPLETE,
            event.meetingId,
            event.title
          );
        }
      }
    });

    this.userNotificationClient.on("suggestionCreated", (event) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.SUGGESTION_CREATED,
          event
        );
      }
    });

    // Handle Slack suggestion ready events
    this.userNotificationClient.on("slackSuggestionReady", (event) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.SLACK_SUGGESTION_READY,
          event
        );
      }
    });

    // Handle post-meeting share ready events
    this.userNotificationClient.on("meetingShareReady", (event) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.MEETING_SHARE_READY,
          event
        );
      }
    });

    // Handle inbox notifications (AI-generated content) - forward to renderer
    this.userNotificationClient.on("inboxNotification", (notification) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.INBOX_ON_NEW,
          notification
        );
      }
    });

    this.authService.on("authenticated", (data) => {
      void this.connectUserNotifications(data.user.id, data.tokens.accessToken);
      this.recordingService.prewarmAudioBridge();
      if (data.googleConnected) {
        void this.triggerInitialCalendarSync();
      }
    });

    this.authService.on("logout", () => {
      void this.userNotificationClient.disconnect();
    });

    this.networkMonitor.on("online", () => {
      const user = this.authService.getCurrentUser();
      const tokens = this.authService.getTokens();
      if (user?.id && tokens?.accessToken) {
        void this.connectUserNotifications(user.id, tokens.accessToken);
      }
    });

    this.recordingService.onStateChanged((state) => {
      const wasActive =
        this.previousRecordingStatus === "starting" ||
        this.previousRecordingStatus === "recording" ||
        this.previousRecordingStatus === "paused";
      const isActive =
        state.status === "starting" ||
        state.status === "recording" ||
        state.status === "paused";

      if (!wasActive && isActive) {
        this.recordingPillDismissed = false;
        this.hideMeetingPromptOverlay();
      }
      if (!isActive) {
        this.recordingPillDismissed = false;
      }
      this.previousRecordingStatus = state.status;
      this.syncRecordingPillVisibility(state);
      this.syncTrayState(state);
    });

    this.meetingDetector.on("meetingDetected", (meeting) => {
      if (!this.authService.isAuthenticated()) {
        return;
      }
      console.log("[MeetingDetector] Meeting detected:", {
        appName: meeting.appName,
        title: meeting.title,
        meetingUrl: meeting.meetingUrl,
      });
      this.maybePromptRecordingAfterJoin({
        eventId: `detected:${meeting.id}`,
        title: meeting.title,
        meetingUrl: meeting.meetingUrl,
        sourceApp: meeting.appName,
      });
    });

    this.meetingDetector.on("error", (error) => {
      console.warn("[MeetingDetector] detection error:", error.message);
    });
  }

  private async connectUserNotifications(
    userId: string,
    token: string
  ): Promise<void> {
    try {
      const wsUrl = this.storageService.getResolvedWsUrl();
      await this.userNotificationClient.connect({
        serverUrl: wsUrl,
        token,
        userId,
      });
    } catch (error) {
      console.error("[App] Failed to connect to notifications:", error);
    }
  }

  private async triggerInitialCalendarSync(): Promise<void> {
    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) return;

    const gatewayUrl = this.storageService.getResolvedApiUrl();
    try {
      await fetch(`${gatewayUrl}/api/calendar/sync`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });
    } catch (error) {
      console.error("[App] Calendar sync failed:", error);
    }
  }

  private normalizeEmail(value?: string | null): string | null {
    const normalized = value?.trim().toLowerCase();
    return normalized ? normalized : null;
  }

  private isSyntheticDetectedEventId(value?: string | null): boolean {
    return Boolean(value?.startsWith("detected:"));
  }

  private normalizeMeetingUrl(value?: string | null): string | null {
    if (!value) return null;
    try {
      const parsed = new URL(value);
      return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "").toLowerCase();
    } catch {
      return value.trim().replace(/\/+$/, "").toLowerCase();
    }
  }

  private normalizeMeetingMatchText(value?: string | null): string {
    if (!value) return "";

    return value
      .trim()
      .toLowerCase()
      .replace(/\bgoogle chrome\b/g, "")
      .replace(/\bmicrosoft edge\b/g, "")
      .replace(/\bchrome\b/g, "")
      .replace(/\bedge\b/g, "")
      .replace(/\bbrave\b/g, "")
      .replace(/\bslack\b/g, "")
      .replace(/\bgoogle meet\b/g, "meet")
      .replace(/\bmeet\s*-\s*/g, "")
      .replace(/[|()[\]{}]/g, " ")
      .replace(/[-:]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  private isFuzzyMeetingTitleMatch(
    candidateTitle: string,
    currentTitle: string
  ): boolean {
    if (!candidateTitle || !currentTitle) return false;
    if (candidateTitle === currentTitle) return true;
    if (candidateTitle.length < 4 || currentTitle.length < 4) return false;
    return (
      candidateTitle.includes(currentTitle) || currentTitle.includes(candidateTitle)
    );
  }

  private normalizeCalendarAttendees(event: CalendarEvent): string[] {
    const deduped = new Set<string>();
    for (const attendee of event.attendees ?? []) {
      const normalized = this.normalizeEmail(attendee);
      if (normalized) {
        deduped.add(normalized);
      }
    }
    return [...deduped];
  }

  private normalizeCalendarAttendeeDetails(event: CalendarEvent): Array<{
    email: string;
    displayName?: string | null;
    isSelf?: boolean;
  }> {
    const selfEmail = this.normalizeEmail(this.authService.getCurrentUser()?.email);
    const detailsByEmail = new Map<
      string,
      {
        email: string;
        displayName?: string | null;
        isSelf?: boolean;
      }
    >();

    for (const attendee of event.attendees ?? []) {
      const normalizedEmail = this.normalizeEmail(attendee);
      if (!normalizedEmail) continue;

      detailsByEmail.set(normalizedEmail, {
        email: normalizedEmail,
        displayName: null,
        isSelf: normalizedEmail === selfEmail,
      });
    }

    for (const profile of event.attendeeProfiles ?? []) {
      const normalizedEmail = this.normalizeEmail(profile.email);
      if (!normalizedEmail) continue;

      detailsByEmail.set(normalizedEmail, {
        email: normalizedEmail,
        displayName: profile.displayName?.trim() || null,
        isSelf: normalizedEmail === selfEmail,
      });
    }

    return [...detailsByEmail.values()];
  }

  private async delay(ms: number): Promise<void> {
    await new Promise<void>((resolve) => {
      timerRegistry.setTimeout(() => resolve(), ms);
    });
  }

  private async fetchCalendarEventsForMatching(
    accessToken: string
  ): Promise<CalendarEvent[]> {
    const gatewayUrl = this.storageService.getResolvedApiUrl();
    const headers = { Authorization: `Bearer ${accessToken}` };

    const doFetchWithRetry = async (
      endpoint: string,
      method: "GET" | "POST"
    ): Promise<Response> => {
      let lastError: unknown;
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        try {
          return await fetch(`${gatewayUrl}${endpoint}`, { method, headers });
        } catch (error) {
          lastError = error;
          console.warn("[Main] Calendar request failed, retrying:", {
            endpoint,
            attempt,
            error:
              error instanceof Error
                ? { message: error.message, cause: error.cause }
                : String(error),
          });
          if (attempt < 3) {
            await this.delay(attempt * 300);
          }
        }
      }
      throw lastError instanceof Error
        ? lastError
        : new Error(String(lastError ?? "Calendar request failed"));
    };

    let response = await doFetchWithRetry("/api/calendar/events?hoursAhead=168", "GET");
    if (!response.ok) {
      throw new Error(`Calendar events fetch failed: ${response.status}`);
    }

    let payload = (await response.json()) as { events?: CalendarEvent[] };
    let events = payload.events ?? [];

    console.log("[Main] Calendar events fetched for matching:", {
      count: events.length,
      candidates: events.map((event) => ({
        id: event.id,
        title: event.title,
        normalizedTitle: this.normalizeMeetingMatchText(event.title),
        meetingUrl: event.meetingUrl,
        attendees: event.attendees?.length ?? 0,
      })),
    });

    if (events.length === 0) {
      await doFetchWithRetry("/api/calendar/sync", "POST");
      console.log("[Main] Triggered calendar sync before matching current call");

      response = await doFetchWithRetry("/api/calendar/events?hoursAhead=168", "GET");
      if (!response.ok) {
        throw new Error(`Calendar events fetch failed after sync: ${response.status}`);
      }

      payload = (await response.json()) as { events?: CalendarEvent[] };
      events = payload.events ?? [];

      console.log("[Main] Calendar events fetched after forced sync:", {
        count: events.length,
        candidates: events.map((event) => ({
          id: event.id,
          title: event.title,
          normalizedTitle: this.normalizeMeetingMatchText(event.title),
          meetingUrl: event.meetingUrl,
          attendees: event.attendees?.length ?? 0,
        })),
      });
    }

    return events;
  }

  private findMatchingCalendarEvent(input: {
    calendarEventId?: string;
    title?: string;
    meetingUrl?: string | null;
    events: CalendarEvent[];
  }): CalendarEvent | null {
    const normalizedTitle = this.normalizeMeetingMatchText(input.title);
    const normalizedUrl = this.normalizeMeetingUrl(input.meetingUrl);

    console.log("[Main] Matching calendar event for current call:", {
      calendarEventId: input.calendarEventId ?? null,
      title: input.title ?? null,
      normalizedTitle,
      meetingUrl: input.meetingUrl ?? null,
      normalizedUrl,
      candidateCount: input.events.length,
    });

    if (input.calendarEventId) {
      const directMatch = input.events.find(
        (event) => event.id === input.calendarEventId
      );
      if (directMatch) {
        console.log("[Main] Matched calendar event by event id:", {
          id: directMatch.id,
          title: directMatch.title,
        });
        return directMatch;
      }
    }

    if (normalizedUrl) {
      const urlMatch = input.events.find(
        (event) => this.normalizeMeetingUrl(event.meetingUrl) === normalizedUrl
      );
      if (urlMatch) {
        console.log("[Main] Matched calendar event by meeting URL:", {
          id: urlMatch.id,
          title: urlMatch.title,
          meetingUrl: urlMatch.meetingUrl,
        });
        return urlMatch;
      }
    }

    if (normalizedTitle) {
      const exactTitleMatch = input.events.find(
        (event) =>
          this.normalizeMeetingMatchText(event.title) === normalizedTitle
      );
      if (exactTitleMatch) {
        console.log("[Main] Matched calendar event by normalized title:", {
          id: exactTitleMatch.id,
          title: exactTitleMatch.title,
        });
        return exactTitleMatch;
      }

      const fuzzyTitleMatch = input.events.find((event) =>
        this.isFuzzyMeetingTitleMatch(
          this.normalizeMeetingMatchText(event.title),
          normalizedTitle
        )
      );
      if (fuzzyTitleMatch) {
        console.log("[Main] Matched calendar event by fuzzy title:", {
          id: fuzzyTitleMatch.id,
          title: fuzzyTitleMatch.title,
        });
        return fuzzyTitleMatch;
      }
    }

    console.log("[Main] No calendar event matched current call");
    return null;
  }

  private async resolveCalendarRecordingContext(input: {
    accessToken: string;
    eventId?: string;
    title?: string;
    meetingUrl?: string | null;
    calendarAttendees?: string[];
  }): Promise<{
    calendarEventId?: string;
    meetingUrl?: string | null;
    calendarAttendees?: string[];
    calendarAttendeeDetails?: Array<{
      email: string;
      displayName?: string | null;
      isSelf?: boolean;
    }>;
    calendarCounterpartEmail?: string | null;
    twoAttendeeSpeakerAttribution: boolean;
  }> {
    const fallbackAttendees = (input.calendarAttendees ?? [])
      .map((attendee) => this.normalizeEmail(attendee))
      .filter((attendee): attendee is string => Boolean(attendee));
    const selfEmail = this.normalizeEmail(this.authService.getCurrentUser()?.email);
    const fallbackAttendeeDetails = fallbackAttendees.map((email) => ({
      email,
      isSelf: email === selfEmail,
    }));
    const fallbackCounterpart =
      fallbackAttendees.length === 2
        ? fallbackAttendees.find(
            (attendee) => attendee !== selfEmail
          ) ?? null
        : null;

    const fallbackCalendarEventId = input.eventId;
    const fallbackContext = {
      calendarEventId: fallbackCalendarEventId,
      meetingUrl: input.meetingUrl ?? null,
      calendarAttendees: fallbackAttendees,
      calendarAttendeeDetails: fallbackAttendeeDetails,
      calendarCounterpartEmail: fallbackCounterpart,
      twoAttendeeSpeakerAttribution: Boolean(fallbackCounterpart),
    };

    const events = await this.fetchCalendarEventsForMatching(input.accessToken);
    const matchedEvent = this.findMatchingCalendarEvent({
      calendarEventId: fallbackCalendarEventId,
      title: input.title,
      meetingUrl: input.meetingUrl,
      events,
    });

    if (!matchedEvent) {
      return fallbackContext;
    }

    const attendees = this.normalizeCalendarAttendees(matchedEvent);
    const attendeeDetails = this.normalizeCalendarAttendeeDetails(matchedEvent);
    const nonSelfAttendees = attendees.filter((attendee) => attendee !== selfEmail);
    const counterpartEmail =
      attendees.length === 2 && nonSelfAttendees.length === 1
        ? nonSelfAttendees[0]
        : null;

    console.log("[Main] Matched calendar event details:", {
      id: matchedEvent.id,
      title: matchedEvent.title,
      meetingUrl: matchedEvent.meetingUrl,
      attendees,
    });
    console.log("[Main] Two-attendee attribution result:", {
      selfEmail,
      counterpartEmail,
      attendees,
      enabled: Boolean(counterpartEmail),
    });

    return {
      calendarEventId: matchedEvent.id,
      meetingUrl: matchedEvent.meetingUrl ?? input.meetingUrl ?? null,
      calendarAttendees: attendees,
      calendarAttendeeDetails: attendeeDetails,
      calendarCounterpartEmail: counterpartEmail,
      twoAttendeeSpeakerAttribution: Boolean(counterpartEmail),
    };
  }

  private normalizeProtocolArg(value?: string | null): string | null {
    if (!value) return null;
    const normalized = value.trim().replace(/^"+|"+$/g, "");
    return normalized.startsWith("collabute://") ? normalized : null;
  }

  private getDeepLinkRoute(parsed: URL): string {
    const host = parsed.host.replace(/^\/+|\/+$/g, "");
    const pathname = parsed.pathname.replace(/^\/+|\/+$/g, "");
    return [host, pathname].filter(Boolean).join("/");
  }

  private syncTrayState(state: RecordingState): void {
    if (!this.trayManager) {
      return;
    }

    const isRecordingState =
      state.status === "starting" ||
      state.status === "recording" ||
      state.status === "paused" ||
      state.status === "stopping";

    if (isRecordingState) {
      const meetingName = state.meetingName ?? "Meeting";
      this.trayManager.setState({
        state: "recording",
        tooltip: `Recording • ${meetingName}`,
        meetingName,
        elapsedTime: state.elapsedSeconds,
      });
      return;
    }

    if (this.trayManager.getState().state === "recording") {
      this.trayManager.setState({ state: "idle", tooltip: "Collabute" });
    }
  }

  private setMeetingSoonTrayState(
    meetingTitle: string,
    minutesUntil: number
  ): void {
    if (!this.trayManager) {
      return;
    }

    if (this.recordingService.getState().status !== "idle") {
      return;
    }

    this.trayManager.setState({
      state: "meeting-soon",
      tooltip: `Meeting soon • ${meetingTitle}`,
      meetingName: meetingTitle,
    });

    if (this.meetingSoonResetTimer) {
      timerRegistry.clearTimeout(this.meetingSoonResetTimer);
    }

    const resetDelayMs =
      Math.max(2, Math.min(minutesUntil + 5, 20)) * 60 * 1000;
    this.meetingSoonResetTimer = timerRegistry.setTimeout(() => {
      if (
        this.recordingService.getState().status === "idle" &&
        this.trayManager?.getState().state === "meeting-soon"
      ) {
        this.trayManager.setState({ state: "idle", tooltip: "Collabute" });
      }
      this.meetingSoonResetTimer = null;
    }, resetDelayMs);
  }

  private getMeetingPromptKey(input: {
    eventId?: string;
    title?: string;
    meetingUrl?: string | null;
    sourceApp?: string;
  }): string {
    if (input.eventId) {
      return input.eventId;
    }
    const title = input.title?.trim() ?? "meeting";
    const url = input.meetingUrl?.trim() ?? "unknown-url";
    const source = input.sourceApp?.trim() ?? "unknown-source";
    return `${source}:${title}:${url}`;
  }

  private markMeetingPromptShown(key: string): void {
    this.promptedMeetingEventIds.add(key);
    timerRegistry.setTimeout(
      () => {
        this.promptedMeetingEventIds.delete(key);
      },
      2 * 60 * 60 * 1000
    );
  }

  private maybePromptMeetingRecording(reminder: CalendarEventReminder): void {
    if (!reminder.meetingUrl) {
      return;
    }
    if (this.recordingService.getState().status !== "idle") {
      return;
    }

    const key = this.getMeetingPromptKey({
      eventId: reminder.eventId,
      title: reminder.title,
      meetingUrl: reminder.meetingUrl,
    });
    if (this.promptedMeetingEventIds.has(key)) {
      return;
    }

    this.markMeetingPromptShown(key);
    const payload = this.buildMeetingPromptPayload(
      {
        eventId: reminder.eventId,
        title: reminder.title,
        meetingUrl: reminder.meetingUrl,
        calendarAttendees: reminder.attendees,
      },
      key
    );
    this.showMeetingPromptOverlay(payload);
  }

  private maybePromptRecordingAfterJoin(input: {
    eventId?: string;
    title?: string;
    meetingUrl?: string | null;
    sourceApp?: string;
  }): void {
    if (this.recordingService.getState().status !== "idle") {
      return;
    }

    const key = this.getMeetingPromptKey(input);
    if (this.promptedMeetingEventIds.has(key)) {
      return;
    }

    this.markMeetingPromptShown(key);

    timerRegistry.setTimeout(() => {
      if (this.recordingService.getState().status !== "idle") {
        return;
      }
      const payload = this.buildMeetingPromptPayload(
        {
          eventId: input.eventId ?? key,
          title: input.title ?? "Current meeting",
          meetingUrl: input.meetingUrl ?? null,
          sourceApp: input.sourceApp,
        },
        key
      );
      this.showMeetingPromptOverlay(payload);
    }, 7000);
  }

  private buildMeetingPromptPayload(
    input: {
      eventId?: string;
      title?: string;
      meetingUrl?: string | null;
      sourceApp?: string;
      calendarAttendees?: string[];
    },
    fallbackEventId: string
  ): MeetingDetectedPromptPayload {
    return {
      eventId: input.eventId ?? fallbackEventId,
      title: input.title?.trim() || "Current meeting",
      meetingUrl: input.meetingUrl ?? null,
      sourceLabel: this.getMeetingSourceLabel(
        input.meetingUrl ?? null,
        input.sourceApp
      ),
      sourceApp: input.sourceApp,
      detectedAt: new Date().toISOString(),
      calendarAttendees: input.calendarAttendees,
    };
  }

  private showMeetingPromptOverlay(
    payload: MeetingDetectedPromptPayload
  ): void {
    if (this.recordingService.getState().status !== "idle") {
      return;
    }

    if (!this.meetingPromptWindow || this.meetingPromptWindow.isDestroyed()) {
      this.pendingMeetingPrompt = payload;
      this.createMeetingPromptWindow();
      return;
    }

    this.pendingMeetingPrompt = payload;
    this.emitMeetingPromptToOverlay(payload);
    this.positionMeetingPromptWindow();
    this.meetingPromptWindow.showInactive();
    this.scheduleMeetingPromptAutoHide();
  }

  private emitMeetingPromptToOverlay(
    payload: MeetingDetectedPromptPayload
  ): void {
    if (!this.meetingPromptWindow || this.meetingPromptWindow.isDestroyed()) {
      return;
    }
    this.pendingMeetingPrompt = payload;
    this.meetingPromptWindow.webContents.send(
      IPC_CHANNELS.MEETING_PROMPT_SHOW,
      payload
    );
  }

  private hideMeetingPromptOverlay(): void {
    if (this.meetingPromptAutoHideTimer) {
      timerRegistry.clearTimeout(this.meetingPromptAutoHideTimer);
      this.meetingPromptAutoHideTimer = null;
    }

    if (!this.meetingPromptWindow || this.meetingPromptWindow.isDestroyed()) {
      this.pendingMeetingPrompt = null;
      return;
    }

    this.pendingMeetingPrompt = null;
    this.meetingPromptWindow.webContents.send(IPC_CHANNELS.MEETING_PROMPT_HIDE);
    this.meetingPromptWindow.hide();
  }

  private scheduleMeetingPromptAutoHide(): void {
    if (this.meetingPromptAutoHideTimer) {
      timerRegistry.clearTimeout(this.meetingPromptAutoHideTimer);
    }
    this.meetingPromptAutoHideTimer = timerRegistry.setTimeout(() => {
      this.hideMeetingPromptOverlay();
    }, 20_000);
  }

  private positionMeetingPromptWindow(): void {
    if (!this.meetingPromptWindow || this.meetingPromptWindow.isDestroyed()) {
      return;
    }

    const bounds = this.getMeetingPromptBounds();
    this.meetingPromptWindow.setBounds(bounds, false);
  }

  private async startRecordingFromMeetingPrompt(input?: {
    eventId?: string;
    title?: string;
    meetingUrl?: string | null;
    calendarEventId?: string;
    calendarAttendees?: string[];
    sourceApp?: string;
  }): Promise<{ success: boolean; error?: string }> {
    if (this.recordingService.getState().status !== "idle") {
      this.hideMeetingPromptOverlay();
      return { success: true };
    }

    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) {
      this.hideMeetingPromptOverlay();
      this.notificationService.showNotification(
        "Sign in required",
        "Please sign in to start recording meetings.",
        { silent: true }
      );
      return { success: false, error: "Not authenticated." };
    }

    const fallbackCalendarEventId =
      input?.calendarEventId ??
      (input?.eventId && !this.isSyntheticDetectedEventId(input.eventId)
        ? input.eventId
        : undefined);

    let calendarContext: {
      calendarEventId?: string;
      meetingUrl?: string | null;
      calendarAttendees?: string[];
      calendarAttendeeDetails?: Array<{
        email: string;
        displayName?: string | null;
        isSelf?: boolean;
      }>;
      calendarCounterpartEmail?: string | null;
      twoAttendeeSpeakerAttribution: boolean;
    } = (() => {
      const selfEmail = this.normalizeEmail(this.authService.getCurrentUser()?.email);
      const attendees = (input?.calendarAttendees ?? [])
        .map((e) => this.normalizeEmail(e))
        .filter((e): e is string => Boolean(e));
      const nonSelf = attendees.filter((e) => e !== selfEmail);
      const counterpart = attendees.length === 2 && nonSelf.length === 1 ? nonSelf[0] : null;
      return {
        calendarEventId: fallbackCalendarEventId,
        meetingUrl: input?.meetingUrl ?? null,
        calendarAttendees: attendees,
        calendarAttendeeDetails: attendees.map((email) => ({
          email,
          isSelf: email === selfEmail,
        })),
        calendarCounterpartEmail: counterpart,
        twoAttendeeSpeakerAttribution: Boolean(counterpart),
      };
    })();

    try {
      calendarContext = await this.resolveCalendarRecordingContext({
        accessToken: tokens.accessToken,
        eventId: fallbackCalendarEventId,
        title: input?.title,
        meetingUrl: input?.meetingUrl ?? null,
        calendarAttendees: input?.calendarAttendees ?? [],
      });
    } catch (error) {
      console.warn("[Main] Failed to resolve calendar recording context:", {
        error:
          error instanceof Error
            ? { message: error.message, cause: error.cause }
            : String(error),
      });
    }

    console.log("[Main] Starting recording from prompt with context:", {
      title: input?.title ?? null,
      meetingUrl: calendarContext.meetingUrl ?? input?.meetingUrl ?? null,
      calendarEventId: calendarContext.calendarEventId ?? null,
      calendarAttendees: calendarContext.calendarAttendees ?? [],
      calendarAttendeeDetails: calendarContext.calendarAttendeeDetails ?? [],
      calendarCounterpartEmail: calendarContext.calendarCounterpartEmail ?? null,
      twoAttendeeSpeakerAttribution:
        calendarContext.twoAttendeeSpeakerAttribution,
    });

    this.hideMeetingPromptOverlay();
    const result = await this.recordingService.start({
      title: input?.title?.trim() || `Meeting ${new Date().toLocaleString()}`,
      serverUrl: this.storageService.getResolvedApiUrl(),
      wsUrl: this.storageService.getResolvedWsUrl(),
      token: tokens.accessToken,
      enableStreaming: true,
      calendarEventId: calendarContext.calendarEventId,
      meetingUrl: calendarContext.meetingUrl ?? input?.meetingUrl ?? null,
      calendarAttendees: calendarContext.calendarAttendees ?? [],
      calendarAttendeeDetails: calendarContext.calendarAttendeeDetails ?? [],
      calendarCounterpartEmail: calendarContext.calendarCounterpartEmail ?? null,
      twoAttendeeSpeakerAttribution:
        calendarContext.twoAttendeeSpeakerAttribution,
    });

    if (!result.success) {
      this.notificationService.showNotification(
        "Couldn't start recording",
        result.error ?? "Open Collabute and start recording manually.",
        { silent: true }
      );
      return { success: false, error: result.error };
    }

    return { success: true };
  }

  private loadUiPreferences(): UiPreferences {
    const raw = this.storageService.getSecure(CollabuteApp.UI_PREFERENCES_KEY);
    if (!raw) {
      return CollabuteApp.DEFAULT_UI_PREFERENCES;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<UiPreferences>;
      return {
        recordingPillEnabled:
          parsed.recordingPillEnabled ??
          CollabuteApp.DEFAULT_UI_PREFERENCES.recordingPillEnabled,
        recordingPillPosition:
          parsed.recordingPillPosition ??
          CollabuteApp.DEFAULT_UI_PREFERENCES.recordingPillPosition,
        meetingDetailSplitNotesTranscript:
          parsed.meetingDetailSplitNotesTranscript ??
          CollabuteApp.DEFAULT_UI_PREFERENCES.meetingDetailSplitNotesTranscript,
      };
    } catch {
      return CollabuteApp.DEFAULT_UI_PREFERENCES;
    }
  }

  private syncNativeTheme(mode: ThemeMode): void {
    nativeTheme.themeSource = mode;

    if (
      process.platform === "darwin" &&
      this.mainWindow &&
      !this.mainWindow.isDestroyed()
    ) {
      this.mainWindow.setVibrancy("sidebar");
    }
  }

  private persistUiPreferences(): void {
    this.storageService.setSecure(
      CollabuteApp.UI_PREFERENCES_KEY,
      JSON.stringify(this.uiPreferences)
    );
  }

  private shouldShowRecordingPill(state: RecordingState): boolean {
    if (!this.uiPreferences.recordingPillEnabled) return false;
    if (this.recordingPillDismissed) return false;
    return (
      state.status === "starting" ||
      state.status === "recording" ||
      state.status === "paused"
    );
  }

  private syncRecordingPillVisibility(
    state = this.recordingService.getState()
  ): void {
    if (!this.shouldShowRecordingPill(state)) {
      if (this.recordingPillWindow && !this.recordingPillWindow.isDestroyed()) {
        this.recordingPillWindow.hide();
      }
      return;
    }

    if (!this.recordingPillWindow || this.recordingPillWindow.isDestroyed()) {
      this.createRecordingPillWindow();
      return;
    }

    if (!this.recordingPillWindow.isVisible()) {
      this.recordingPillWindow.showInactive();
    }
  }

  private createRecordingPillWindow(): void {
    if (this.recordingPillWindow && !this.recordingPillWindow.isDestroyed()) {
      return;
    }

    const primaryDisplay = screen.getPrimaryDisplay();
    const workArea = primaryDisplay.workArea;
    const width = 156;
    const height = 30;

    const defaultX = Math.floor(workArea.x + workArea.width - width - 24);
    const defaultY = Math.floor(workArea.y + 28);
    const x = this.uiPreferences.recordingPillPosition?.x ?? defaultX;
    const y = this.uiPreferences.recordingPillPosition?.y ?? defaultY;

    const isProd = !MAIN_WINDOW_VITE_DEV_SERVER_URL;
    const preloadPath = isProd
      ? path.join(
          app.getAppPath(),
          MAIN_WINDOW_VITE_BUNDLE_DIR,
          "build",
          "preload.js"
        )
      : path.join(__dirname, "preload.js");

    this.recordingPillWindow = new BrowserWindow({
      width,
      height,
      x,
      y,
      minWidth: width,
      minHeight: height,
      maxWidth: width,
      maxHeight: height,
      frame: false,
      transparent: true,
      hasShadow: true,
      resizable: false,
      movable: true,
      fullscreenable: false,
      minimizable: false,
      maximizable: false,
      closable: false,
      focusable: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    this.recordingPillWindow.setAlwaysOnTop(true, "floating");
    this.recordingPillWindow.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
    });

    this.recordingPillWindow.on("moved", () => {
      if (!this.recordingPillWindow || this.recordingPillWindow.isDestroyed()) {
        return;
      }
      const [nextX, nextY] = this.recordingPillWindow.getPosition();
      this.uiPreferences = {
        ...this.uiPreferences,
        recordingPillPosition: { x: nextX, y: nextY },
      };
      this.persistUiPreferences();
    });

    this.recordingPillWindow.on("closed", () => {
      this.recordingPillWindow = null;
    });

    if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
      this.recordingPillWindow.loadURL(
        `${MAIN_WINDOW_VITE_DEV_SERVER_URL}?overlay=recording-pill`
      );
    } else {
      this.recordingPillWindow.loadURL(
        "collabute-app://./index.html?overlay=recording-pill"
      );
    }

    this.recordingPillWindow.once("ready-to-show", () => {
      this.recordingPillWindow?.showInactive();
    });
  }

  private createMeetingPromptWindow(): void {
    if (this.meetingPromptWindow && !this.meetingPromptWindow.isDestroyed()) {
      return;
    }

    const { width, height, x, y } = this.getMeetingPromptBounds();

    const isProd = !MAIN_WINDOW_VITE_DEV_SERVER_URL;
    const preloadPath = isProd
      ? path.join(
          app.getAppPath(),
          MAIN_WINDOW_VITE_BUNDLE_DIR,
          "build",
          "preload.js"
        )
      : path.join(__dirname, "preload.js");

    this.meetingPromptWindow = new BrowserWindow({
      width,
      height,
      x,
      y,
      minWidth: width,
      minHeight: height,
      maxWidth: width,
      maxHeight: height,
      frame: false,
      transparent: true,
      hasShadow: true,
      resizable: false,
      movable: false,
      fullscreenable: false,
      minimizable: false,
      maximizable: false,
      closable: false,
      focusable: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    this.meetingPromptWindow.setAlwaysOnTop(true, "floating");
    this.meetingPromptWindow.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
    });
    this.meetingPromptWindow.setContentProtection(true);

    this.meetingPromptWindow.on("closed", () => {
      this.meetingPromptWindow = null;
      this.pendingMeetingPrompt = null;
    });

    this.meetingPromptWindow.webContents.on("did-finish-load", () => {
      if (!this.pendingMeetingPrompt) {
        return;
      }
      this.emitMeetingPromptToOverlay(this.pendingMeetingPrompt);
      this.positionMeetingPromptWindow();
      this.meetingPromptWindow?.showInactive();
      this.scheduleMeetingPromptAutoHide();
    });

    if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
      this.meetingPromptWindow.loadURL(
        `${MAIN_WINDOW_VITE_DEV_SERVER_URL}?overlay=meeting-detected`
      );
    } else {
      this.meetingPromptWindow.loadURL(
        "collabute-app://./index.html?overlay=meeting-detected"
      );
    }
  }

  private getMeetingSourceLabel(
    meetingUrl: string | null,
    sourceApp?: string
  ): string {
    if (!meetingUrl) {
      return sourceApp || "Meeting";
    }
    try {
      const host = new URL(meetingUrl).hostname.toLowerCase();
      if (host.includes("meet.google")) return "Google Meet";
      if (host.includes("zoom")) return "Zoom";
      if (host.includes("teams")) return "Microsoft Teams";
      if (host.includes("webex")) return "Webex";
      if (host.includes("slack")) return "Slack Huddle";
      return host.replace(/^www\./, "");
    } catch {
      return sourceApp || "Meeting";
    }
  }

  private getMeetingPromptWorkArea() {
    const cursorPoint = screen.getCursorScreenPoint();
    return screen.getDisplayNearestPoint(cursorPoint).workArea;
  }

  private getMeetingPromptBounds() {
    const workArea = this.getMeetingPromptWorkArea();
    const width = Math.min(400, Math.max(320, workArea.width - 32));
    const height = 64;
    const x = Math.floor(workArea.x + workArea.width - width - 16);
    const y = Math.floor(workArea.y + 14);

    return { x, y, width, height };
  }

  async initialize(): Promise<void> {
    if (process.defaultApp) {
      if (process.argv.length >= 2) {
        app.setAsDefaultProtocolClient("collabute", process.execPath, [
          path.resolve(process.argv[1]),
        ]);
      }
    } else {
      app.setAsDefaultProtocolClient("collabute");
    }

    app.on("open-url", (event, url) => {
      event.preventDefault();
      const normalized = this.normalizeProtocolArg(url);
      if (normalized) {
        this.handleDeepLink(normalized);
      }
    });

    const gotTheLock = app.requestSingleInstanceLock();
    if (!gotTheLock) {
      app.quit();
      return;
    }

    app.on("second-instance", (_, argv) => {
      const url = argv
        .map((arg) => this.normalizeProtocolArg(arg))
        .find((arg): arg is string => Boolean(arg));
      if (url) {
        this.handleDeepLink(url);
      }
      this.showMainWindow();
    });

    app.on("ready", () => this.onReady());
    app.on("window-all-closed", () => this.onWindowAllClosed());
    app.on("activate", () => this.onActivate());
    app.on("before-quit", () => this.onBeforeQuit());

    const launchUrl = process.argv
      .map((arg) => this.normalizeProtocolArg(arg))
      .find((arg): arg is string => Boolean(arg));
    if (launchUrl) {
      app.whenReady().then(() => this.handleDeepLink(launchUrl));
    }
  }

  private handleDeepLink(url: string): void {
    try {
      const parsed = new URL(url);
      const route = this.getDeepLinkRoute(parsed);
      console.log("[App] Handling deep link:", url);

      if (route === "auth/callback") {
        this.authService.handleAuthCallback(url);
        if (this.mainWindow) {
          this.mainWindow.show();
          this.mainWindow.focus();
        }
      }

      if (route === "auth/google/callback") {
        void this.handleGoogleOAuthCallback(parsed);
      }

      // Generic open/focus: collabute://open — used by integration success pages
      if (route === "open") {
        if (this.mainWindow) {
          this.mainWindow.show();
          this.mainWindow.focus();
        }
      }

      // Marketplace link claim: collabute://integrations/vercel/claim?pendingId=...
      if (route === "integrations/vercel/claim") {
        void this.handleVercelPendingClaim(parsed);
      }

      // Billing: collabute://billing/success or collabute://billing/cancel
      if (route === "billing/success") {
        if (this.mainWindow) {
          this.mainWindow.webContents.send(IPC_CHANNELS.BILLING_SUCCESS, {
            sessionId: parsed.searchParams.get("session_id"),
          });
          this.mainWindow.show();
          this.mainWindow.focus();
        }
      } else if (route === "billing/cancel") {
        if (this.mainWindow) {
          this.mainWindow.webContents.send(IPC_CHANNELS.BILLING_CANCEL);
          this.mainWindow.show();
          this.mainWindow.focus();
        }
      }
    } catch (error) {
      console.error("[App] Failed to handle deep link:", error);
    }
  }

  private async handleGoogleOAuthCallback(parsed: URL): Promise<void> {
    const code = parsed.searchParams.get("code");
    if (!code) {
      console.error("[App] Google OAuth callback missing code");
      return;
    }

    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) {
      console.error("[App] Not authenticated for Google OAuth callback");
      return;
    }

    const gatewayUrl = this.storageService.getResolvedApiUrl();

    try {
      const response = await fetch(`${gatewayUrl}/api/google-oauth/callback`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        body: JSON.stringify({ code }),
      });

      if (response.ok) {
        console.log("[App] Google OAuth connected successfully");
        // Notify renderer to refresh status
        if (this.mainWindow) {
          this.mainWindow.webContents.send(
            IPC_CHANNELS.GOOGLE_CALENDAR_CALLBACK,
            { success: true }
          );
          this.mainWindow.show();
          this.mainWindow.focus();
        }
      } else {
        const error = await response.text();
        console.error("[App] Google OAuth callback failed:", error);
        if (this.mainWindow) {
          this.mainWindow.webContents.send(
            IPC_CHANNELS.GOOGLE_CALENDAR_CALLBACK,
            { success: false, error }
          );
        }
      }
    } catch (error) {
      console.error("[App] Google OAuth callback error:", error);
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.GOOGLE_CALENDAR_CALLBACK,
          {
            success: false,
            error: error instanceof Error ? error.message : "Unknown error",
          }
        );
      }
    }
  }

  private async handleVercelPendingClaim(parsed: URL): Promise<void> {
    const pendingId = parsed.searchParams.get("pendingId");
    if (!pendingId) {
      console.error("[Vercel] Pending claim callback missing pendingId");
      return;
    }

    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) {
      this.notificationService.showNotification(
        "Vercel link requires sign-in",
        "Please sign in to Collabute, then retry linking your Vercel installation."
      );
      if (this.mainWindow) {
        this.mainWindow.show();
        this.mainWindow.focus();
      }
      return;
    }

    const serverUrl = this.storageService.getResolvedApiUrl();

    try {
      const response = await fetch(
        `${serverUrl}/api/vercel/oauth/pending/${encodeURIComponent(pendingId)}/claim`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        }
      );

      if (!response.ok) {
        const errorText = await response.text().catch(() => "Unknown error");
        console.error("[Vercel] Failed to claim pending link:", errorText);
        this.notificationService.showNotification(
          "Vercel link failed",
          "We could not link this Vercel installation. Open settings and try again."
        );
        if (this.mainWindow) {
          this.mainWindow.webContents.send(IPC_CHANNELS.INTEGRATION_CALLBACK, {
            provider: "vercel",
            success: false,
            error: errorText,
          });
          this.mainWindow.show();
          this.mainWindow.focus();
        }
        return;
      }

      await this.authService.refreshSession().catch(() => undefined);

      if (this.mainWindow) {
        this.mainWindow.webContents.send(IPC_CHANNELS.INTEGRATION_CALLBACK, {
          provider: "vercel",
          success: true,
        });
        this.mainWindow.show();
        this.mainWindow.focus();
      }

      this.notificationService.showNotification(
        "Vercel linked",
        "Your Vercel installation is now connected to Collabute."
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error("[Vercel] Pending claim failed:", message);
      this.notificationService.showNotification(
        "Vercel link failed",
        "Network error while linking Vercel. Please try again."
      );
      if (this.mainWindow) {
        this.mainWindow.webContents.send(IPC_CHANNELS.INTEGRATION_CALLBACK, {
          provider: "vercel",
          success: false,
          error: message,
        });
      }
    }
  }

  private async onReady(): Promise<void> {
    console.log("[Collabute] onReady: entered");
    this.setupLogging();

    // Initialize PostHog logger for OpenTelemetry logs
    posthogLogger.initialize();

    registerIpcHandlers(
      this.permissionsService,
      this.storageService,
      this.recordingService,
      this.speechInputService,
      this.authService,
      this.notificationService,
      this.networkMonitor,
      {
        onUiPreferencesChanged: (preferences) => {
          const wasEnabled = this.uiPreferences.recordingPillEnabled;
          this.uiPreferences = preferences;
          if (!wasEnabled && preferences.recordingPillEnabled) {
            this.recordingPillDismissed = false;
          }
          this.syncRecordingPillVisibility();
        },
        onThemeModeChanged: (mode) => {
          this.syncNativeTheme(mode);
        },
        onRecordingPillDismiss: () => {
          this.recordingPillDismissed = true;
          this.syncRecordingPillVisibility();
        },
        onMeetingPromptStartRecording: (input) =>
          this.startRecordingFromMeetingPrompt(input),
        onMeetingPromptDismiss: () => {
          this.hideMeetingPromptOverlay();
        },
      }
    );

    this.networkMonitor.start();
    ipcHandlerRegistry.registerHandler(IPC_CHANNELS.NETWORK_GET_STATUS, () =>
      this.networkMonitor.isOnline()
    );

    // Register custom protocol handler so the renderer can be served via collabute-app://
    // instead of file://. This gives the page a real origin so ES module scripts,
    // CSP 'self', and fetch() all work correctly in the packaged app.
    if (!MAIN_WINDOW_VITE_DEV_SERVER_URL) {
      const rendererBase = path.join(
        app.getAppPath(),
        MAIN_WINDOW_VITE_BUNDLE_DIR,
        "renderer",
        MAIN_WINDOW_VITE_NAME
      );
      console.log("[Collabute] Renderer base for protocol:", rendererBase);

      protocol.handle("collabute-app", (request) => {
        const requestUrl = new URL(request.url);
        // Resolve the requested pathname relative to the renderer directory
        let pathname = decodeURIComponent(requestUrl.pathname);
        if (pathname.startsWith("/")) {
          pathname = pathname.slice(1);
        }
        if (pathname.startsWith("./")) {
          pathname = pathname.slice(2);
        }
        if (!pathname || pathname.endsWith("/")) {
          pathname = path.posix.join(pathname, "index.html");
        }

        const normalizedPath = path
          .normalize(pathname)
          .replace(/^([/\\])+/, "");
        const resolvedPath = path.resolve(rendererBase, normalizedPath);
        const rendererBaseResolved = path.resolve(rendererBase);

        if (
          normalizedPath.split(path.sep).includes("..") ||
          (resolvedPath !== rendererBaseResolved &&
            !resolvedPath.startsWith(rendererBaseResolved + path.sep))
        ) {
          console.warn(
            "[Collabute] Protocol blocked path traversal:",
            requestUrl.pathname
          );
          return new Response("Not found", { status: 404 });
        }

        console.log(
          "[Collabute] Protocol serving:",
          requestUrl.pathname,
          "→",
          resolvedPath
        );
        return net.fetch(pathToFileURL(resolvedPath).toString());
      });
    }

    // Set CSP via session headers (works for custom protocol, not just HTTP)
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          "Content-Security-Policy": [
            [
              "default-src 'self' data:",
              // In dev, Vite's React plugin injects an inline HMR preamble script
              `script-src 'self' 'unsafe-eval' https://*.posthog.com https://us.i.posthog.com https://eu.i.posthog.com https://us-assets.i.posthog.com https://eu-assets.i.posthog.com${MAIN_WINDOW_VITE_DEV_SERVER_URL ? " 'unsafe-inline'" : ""}`,
              "style-src 'self' 'unsafe-inline'",
              "connect-src 'self' https://api.workos.com https://*.workos.com https://*.posthog.com https://us.i.posthog.com wss://*.posthog.com ws://localhost:* wss://localhost:* http://localhost:* ws://127.0.0.1:* wss://127.0.0.1:* http://127.0.0.1:* https://*.up.railway.app https://api.collabute.com https://*.collabute.com wss://api.collabute.com wss://*.collabute.com https://*.collabute.ai wss://*.collabute.ai",
              "img-src 'self' data: blob: https://*.workos.com https://*.workoscdn.com https://workoscdn.com https://*.googleusercontent.com https://cdn.workos.com https://lh3.googleusercontent.com https://*.posthog.com https://*.linear.app https://public.linear.app https://logo.clearbit.com",
              "font-src 'self' data: https://*.posthog.com",
              "worker-src 'self' blob:",
            ].join("; "),
          ],
        },
      });
    });

    // Set dock icon
    if (process.platform === "darwin" && app.dock) {
      const iconPath = app.isPackaged
        ? path.join(process.resourcesPath, "assets", "icons", "app-icon.png")
        : path.join(app.getAppPath(), "assets", "icons", "app-icon.png");
      const icon = nativeImage.createFromPath(iconPath);
      if (!icon.isEmpty()) {
        app.dock.setIcon(icon);
      }
    }

    console.log("[Collabute] onReady: before auth initialize");
    await this.authService.initialize();
    console.log("[Collabute] onReady: after auth initialize");

    if (this.authService.isAuthenticated()) {
      const user = this.authService.getCurrentUser();
      const tokens = this.authService.getTokens();
      if (user && tokens) {
        void this.connectUserNotifications(user.id, tokens.accessToken);
      }
    }

    // Start performance monitoring
    mainProcessMonitor.startMonitoring(60000); // Monitor every minute
    console.log("[Collabute] onReady: before createMainWindow");

    // Set up application menu with Check for Updates
    this.setupApplicationMenu();

    // Initialize auto-updater (check silently on startup)
    this.initializeUpdater();

    this.trayManager = new TrayManager(
      () => this.toggleMainWindow(),
      () => this.showMainWindow()
    );
    this.createMainWindow();
    console.log("[Collabute] onReady: createMainWindow called");

    if (this.mainWindow) {
      this.notificationService.setMainWindow(this.mainWindow);
    }

    this.syncRecordingPillVisibility();
    this.meetingDetector.start();
  }

  private createMainWindow(): void {
    // Guard: avoid duplicate windows when activate fires before onReady finishes
    // (macOS can emit activate while onReady is awaiting authService.initialize())
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      return;
    }

    const primaryDisplay = screen.getPrimaryDisplay();
    const { width: screenWidth, height: screenHeight } =
      primaryDisplay.workAreaSize;

    const windowWidth = 1200;
    const windowHeight = 800;

    // In production, resolve paths from app root so they work reliably inside asar
    const isProd = !MAIN_WINDOW_VITE_DEV_SERVER_URL;
    const preloadPath = isProd
      ? path.join(
          app.getAppPath(),
          MAIN_WINDOW_VITE_BUNDLE_DIR,
          "build",
          "preload.js"
        )
      : path.join(__dirname, "preload.js");
    const rendererPath = isProd
      ? path.join(
          app.getAppPath(),
          MAIN_WINDOW_VITE_BUNDLE_DIR,
          "renderer",
          MAIN_WINDOW_VITE_NAME,
          "index.html"
        )
      : path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`);

    console.log("[Collabute] isProd:", isProd);
    console.log("[Collabute] Preload path:", preloadPath);
    console.log("[Collabute] Renderer path:", rendererPath);
    console.log("[Collabute] __dirname:", __dirname);
    console.log("[Collabute] app.getAppPath():", app.getAppPath());

    this.mainWindow = new BrowserWindow({
      width: windowWidth,
      height: windowHeight,
      x: Math.floor((screenWidth - windowWidth) / 2),
      y: Math.floor((screenHeight - windowHeight) / 2),
      minWidth: 800,
      minHeight: 600,
      transparent: true,
      titleBarStyle: "hiddenInset",
      vibrancy: "sidebar",
      visualEffectState: "active",
      backgroundColor: "#00000000",
      show: false,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    updaterService.setMainWindow(this.mainWindow);

    // Diagnostic: log renderer load failures
    this.mainWindow.webContents.on(
      "did-fail-load",
      (_event, errorCode, errorDescription, validatedURL) => {
        console.error("[Collabute] did-fail-load:", {
          errorCode,
          errorDescription,
          validatedURL,
        });
      }
    );

    this.mainWindow.webContents.on("render-process-gone", (_event, details) => {
      console.error("[Collabute] render-process-gone:", details);
    });

    this.mainWindow.webContents.on("unresponsive", () => {
      console.warn("[Collabute] renderer unresponsive");
    });

    // Diagnostic: confirm when page finishes loading
    this.mainWindow.webContents.on("did-finish-load", () => {
      console.log("[Collabute] did-finish-load: renderer loaded successfully");
    });

    // Forward renderer console messages to main process stdout for debugging packaged apps
    this.mainWindow.webContents.on(
      "console-message",
      (_event, level, message, line, sourceId) => {
        const levelTag = ["VERBOSE", "INFO", "WARN", "ERROR"][level] ?? "LOG";
        console.log(`[Renderer:${levelTag}] ${message} (${sourceId}:${line})`);
      }
    );

    if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
      this.mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
    } else {
      // Use custom protocol instead of loadFile so ES module scripts work.
      // file:// has a null origin which breaks <script type="module"> in Chromium.
      this.mainWindow.loadURL("collabute-app://./index.html");
    }

    this.mainWindow.once("ready-to-show", () => {
      this.mainWindow?.show();
    });

    // Handle window close - cleanup resources before destruction
    this.mainWindow.on("close", (event) => {
      // On macOS, don't quit on window close - hide instead
      // BUT: allow closing if app is quitting (e.g., Cmd+Q)
      if (
        process.platform === "darwin" &&
        !this.isQuitting &&
        !updaterService.isInstallingUpdate()
      ) {
        event.preventDefault();
        this.mainWindow?.hide();
        return;
      }
      // On other platforms, or when quitting, cleanup before closing
      this.cleanupWindow();
    });

    this.mainWindow.on("closed", () => {
      // Cleanup IPC handlers associated with this window
      if (this.mainWindow) {
        ipcHandlerRegistry.cleanupWindow(this.mainWindow.id);
      }
      this.mainWindow = null;
    });

    // Intercept new window requests (popups) and open OAuth URLs in system browser
    this.mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      const oauthDomains = [
        "accounts.google.com",
        "api.workos.com",
        "auth.workos.com",
        "pipes.workos.com",
      ];
      const urlObj = new URL(url);
      if (oauthDomains.some((domain) => urlObj.hostname.includes(domain))) {
        shell.openExternal(url);
        return { action: "deny" };
      }
      // Allow other popups to open normally
      return { action: "allow" };
    });

    // Also intercept navigation to OAuth URLs within the window
    this.mainWindow.webContents.on("will-navigate", (event, url) => {
      const oauthDomains = [
        "accounts.google.com",
        "api.workos.com",
        "auth.workos.com",
        "pipes.workos.com",
      ];
      try {
        const urlObj = new URL(url);
        if (oauthDomains.some((domain) => urlObj.hostname.includes(domain))) {
          event.preventDefault();
          shell.openExternal(url);
        }
      } catch {
        // Invalid URL, let it proceed
      }
    });

    if (process.env.NODE_ENV === "development" || debugElectron) {
      this.mainWindow.webContents.openDevTools({ mode: "detach" });
    }
  }

  private setupLogging(): void {
    try {
      const logsDir = path.join(app.getPath("userData"), "logs");
      fs.mkdirSync(logsDir, { recursive: true });
      const logFile = path.join(logsDir, "main.log");
      this.logStream = fs.createWriteStream(logFile, { flags: "a" });
      console.log("[Collabute] Log file:", logFile);

      const write = (level: string, args: unknown[]) => {
        const line = `[${new Date().toISOString()}] [${level}] ${args
          .map((arg) =>
            typeof arg === "string" ? arg : JSON.stringify(arg, null, 2)
          )
          .join(" ")}\n`;
        this.logStream?.write(line);
      };

      const orig = {
        log: console.log,
        warn: console.warn,
        error: console.error,
      };

      console.log = (...args: unknown[]) => {
        write("INFO", args);
        orig.log(...args);
      };
      console.warn = (...args: unknown[]) => {
        write("WARN", args);
        orig.warn(...args);
      };
      console.error = (...args: unknown[]) => {
        write("ERROR", args);
        orig.error(...args);
      };
    } catch (error) {
      console.error("[Collabute] Failed to initialize logging:", error);
    }
  }

  private toggleMainWindow(): void {
    if (!this.mainWindow) {
      this.createMainWindow();
      return;
    }

    if (this.mainWindow.isVisible()) {
      this.mainWindow.hide();
    } else {
      this.mainWindow.show();
      this.mainWindow.focus();
    }
  }

  private showMainWindow(): void {
    if (!this.mainWindow) {
      this.createMainWindow();
      return;
    }

    if (this.mainWindow.isMinimized()) {
      this.mainWindow.restore();
    }

    if (!this.mainWindow.isVisible()) {
      this.mainWindow.show();
    }

    this.mainWindow.focus();
  }

  private onWindowAllClosed(): void {
    if (process.platform !== "darwin") {
      app.quit();
    }
  }

  private onActivate(): void {
    // If no windows exist, create a new one
    if (BrowserWindow.getAllWindows().length === 0) {
      this.createMainWindow();
      return;
    }

    // If main window exists but is hidden, show it
    if (this.mainWindow) {
      this.showMainWindow();
    }
  }

  private cleanupWindow(): void {
    // Cleanup resources before window closes
    // Note: Don't destroy services here as they're shared
    // Just cleanup window-specific resources
    if (this.mainWindow) {
      ipcHandlerRegistry.cleanupWindow(this.mainWindow.id);
      ipcBroadcaster.cleanup();
    }
  }

  private setupApplicationMenu(): void {
    const isMac = process.platform === "darwin";

    const template: Electron.MenuItemConstructorOptions[] = [
      // App menu (macOS only)
      ...(isMac
        ? [
            {
              label: app.name,
              submenu: [
                { role: "about" as const },
                { type: "separator" as const },
                {
                  label: "Check for Updates...",
                  click: () => this.checkForUpdatesManual(),
                },
                { type: "separator" as const },
                { role: "services" as const },
                { type: "separator" as const },
                { role: "hide" as const },
                { role: "hideOthers" as const },
                { role: "unhide" as const },
                { type: "separator" as const },
                { role: "quit" as const },
              ],
            },
          ]
        : []),
      // Edit menu
      {
        label: "Edit",
        submenu: [
          { role: "undo" },
          { role: "redo" },
          { type: "separator" },
          { role: "cut" },
          { role: "copy" },
          { role: "paste" },
          ...(isMac
            ? [
                { role: "pasteAndMatchStyle" as const },
                { role: "delete" as const },
                { role: "selectAll" as const },
              ]
            : [
                { role: "delete" as const },
                { type: "separator" as const },
                { role: "selectAll" as const },
              ]),
        ],
      },
      // View menu
      {
        label: "View",
        submenu: [
          { role: "reload" },
          { role: "forceReload" },
          { role: "toggleDevTools" },
          { type: "separator" },
          { role: "resetZoom" },
          { role: "zoomIn" },
          { role: "zoomOut" },
          { type: "separator" },
          { role: "togglefullscreen" },
        ],
      },
      // Window menu
      {
        label: "Window",
        submenu: [
          { role: "minimize" },
          { role: "zoom" },
          ...(isMac
            ? [
                { type: "separator" as const },
                { role: "front" as const },
                { type: "separator" as const },
                { role: "window" as const },
              ]
            : [{ role: "close" as const }]),
        ],
      },
      // Help menu (non-Mac platforms get Check for Updates here)
      {
        role: "help",
        submenu: [
          {
            label: "Learn More",
            click: () => shell.openExternal("https://collabute.com"),
          },
          ...(!isMac
            ? [
                { type: "separator" as const },
                {
                  label: "Check for Updates...",
                  click: () => this.checkForUpdatesManual(),
                },
              ]
            : []),
        ],
      },
    ];

    const menu = Menu.buildFromTemplate(template);
    Menu.setApplicationMenu(menu);
  }

  private initializeUpdater(): void {
    // Set main window for dialogs when available
    if (this.mainWindow) {
      updaterService.setMainWindow(this.mainWindow);
    }

    // Listen for status changes to broadcast to renderer
    updaterService.on("status-changed", (status) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.UPDATE_STATUS_CHANGED,
          status
        );
      }
    });

    // Check for updates on startup once the app is settled.
    setTimeout(() => {
      void this.checkForUpdatesOnLaunch();
    }, 5000);
  }

  private async checkForUpdatesOnLaunch(): Promise<void> {
    try {
      const status = await updaterService.checkForUpdates(true);

      if (status.status !== "available") {
        return;
      }

      const shouldDownload = await updaterService.showUpdateAvailableDialog(
        status.version
      );

      if (shouldDownload) {
        await updaterService.downloadUpdate();
      }
    } catch (err) {
      console.error("[App] Startup update check failed:", err);
    }
  }

  private async checkForUpdatesManual(): Promise<void> {
    const status = await updaterService.checkForUpdates(false);

    if (status.status === "not-available") {
      await updaterService.showNoUpdateDialog();
    } else if (status.status === "available") {
      const shouldDownload = await updaterService.showUpdateAvailableDialog(
        status.version
      );

      if (shouldDownload) {
        await updaterService.downloadUpdate();
      }
    }
  }

  private onBeforeQuit(): void {
    // Mark that we're quitting - this allows window close to proceed on macOS
    this.isQuitting = true;
    this.hideMeetingPromptOverlay();
    if (this.recordingPillWindow && !this.recordingPillWindow.isDestroyed()) {
      this.recordingPillWindow.destroy();
      this.recordingPillWindow = null;
    }
    if (this.meetingPromptWindow && !this.meetingPromptWindow.isDestroyed()) {
      this.meetingPromptWindow.destroy();
      this.meetingPromptWindow = null;
    }

    // Cleanup all services and resources
    this.recordingService.destroy();
    this.authService.destroy();
    this.userNotificationClient.destroy();
    this.meetingDetector.stop();
    this.trayManager?.destroy();
    // Cleanup all IPC handlers
    ipcHandlerRegistry.cleanupAll();
    // Cleanup all timers
    timerRegistry.clearAll();
    // Cleanup IPC broadcaster
    ipcBroadcaster.cleanup();
    // Stop performance monitoring
    mainProcessMonitor.stopMonitoring();
    // Shutdown PostHog logger
    void posthogLogger.shutdown();
  }

  getMainWindow(): BrowserWindow | null {
    return this.mainWindow;
  }

  getTrayManager(): TrayManager | null {
    return this.trayManager;
  }

  getAuthService(): AuthService {
    return this.authService;
  }
}

const collabuteApp = new CollabuteApp();
collabuteApp.initialize();

export { collabuteApp };
