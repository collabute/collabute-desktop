import { Notification, BrowserWindow } from "electron";
import { EventEmitter } from "events";
import type { StorageService } from "./storage";
import type {
  CalendarEventReminder,
  InboxNotification,
  NativeNotificationEvent,
  NotificationSettings,
} from "../../shared/types";
import {
  NOTIFICATION_TITLES,
  NOTIFICATION_BODY,
} from "../constants/notifications";
import { tMain } from "../i18n";
import {
  getAgentMessageSenderLabel,
  isAgentMessage,
  resolveAgentMessageAction,
} from "../../shared/agent-message";

const DEFAULT_SETTINGS: NotificationSettings = {
  enabled: true,
  sound: false,
  meetingReminders: true,
  reminderMinutesBefore: [10, 1],
};

const SETTINGS_KEY = "notification-settings";

export class NotificationService extends EventEmitter {
  private storage: StorageService;
  private mainWindow: BrowserWindow | null = null;

  constructor(storage: StorageService) {
    super();
    this.storage = storage;
  }

  setMainWindow(window: BrowserWindow): void {
    this.mainWindow = window;
  }

  /**
   * Gets notification settings
   */
  async getSettings(): Promise<NotificationSettings> {
    try {
      const settings = await this.storage.getSecure(SETTINGS_KEY);
      if (settings) {
        return JSON.parse(settings);
      }
    } catch {
      // Ignore parse errors
    }
    return DEFAULT_SETTINGS;
  }

  /**
   * Updates notification settings
   */
  async setSettings(
    settings: Partial<NotificationSettings>
  ): Promise<NotificationSettings> {
    const current = await this.getSettings();
    const updated = { ...current, ...settings };
    await this.storage.setSecure(SETTINGS_KEY, JSON.stringify(updated));
    return updated;
  }

  /**
   * Shows a meeting reminder notification
   */
  async showMeetingReminder(reminder: CalendarEventReminder): Promise<void> {
    const settings = await this.getSettings();

    if (!settings.enabled || !settings.meetingReminders) {
      return;
    }

    const title =
      reminder.minutesUntil <= 1
        ? tMain("Meeting starting now")
        : tMain("Meeting in {minutes} minutes", {
            minutes: reminder.minutesUntil,
          });

    const notification = new Notification({
      title,
      subtitle: this.getMeetingSourceLabel(reminder.meetingUrl),
      body: reminder.prepReady
        ? `${reminder.title}\n${tMain("Prep is ready")}`
        : reminder.title,
      silent: !settings.sound,
      urgency: reminder.reminderType === "1min" ? "critical" : "normal",
    });

    let interacted = false;

    notification.on("show", () => {
      this.emitNotificationEvent({
        type: "shown",
        notificationType: "meeting-starting",
        surface: "native",
        title: reminder.title,
        eventId: reminder.eventId,
        meetingUrl: reminder.meetingUrl,
        hasSound: settings.sound,
      });
    });

    notification.on("click", () => {
      interacted = true;
      this.emitNotificationEvent({
        type: "clicked",
        notificationType: "meeting-starting",
        surface: "native",
        title: reminder.title,
        eventId: reminder.eventId,
        meetingUrl: reminder.meetingUrl,
        hasSound: settings.sound,
      });
      this.emit("notification-clicked", {
        type: "meeting-reminder",
        eventId: reminder.eventId,
        title: reminder.title,
        meetingUrl: reminder.meetingUrl,
      });

      this.focusMainWindow();
    });

    notification.on("close", () => {
      if (interacted) return;
      this.emitNotificationEvent({
        type: "dismissed",
        notificationType: "meeting-starting",
        surface: "native",
        title: reminder.title,
        eventId: reminder.eventId,
        meetingUrl: reminder.meetingUrl,
        hasSound: settings.sound,
      });
    });

    notification.show();
  }

  /**
   * Shows a native prompt asking whether to start recording when a meeting is about to start.
   */
  async showMeetingDetectedPrompt(
    reminder: Pick<
      CalendarEventReminder,
      "eventId" | "title" | "meetingUrl"
    > & { sourceApp?: string }
  ): Promise<void> {
    const settings = await this.getSettings();
    if (!settings.enabled || !settings.meetingReminders) {
      return;
    }

    const supportsActions =
      process.platform === "darwin" || process.platform === "win32";

    const notification = new Notification({
      title: tMain(NOTIFICATION_TITLES.MEETING_DETECTED),
      subtitle: this.getMeetingSourceLabel(
        reminder.meetingUrl,
        reminder.sourceApp
      ),
      body: reminder.title || tMain(NOTIFICATION_BODY.UNTITLED_MEETING),
      silent: !settings.sound,
      urgency: "critical",
      ...(supportsActions
        ? {
            actions: [
              { type: "button", text: tMain("Take Notes") },
              { type: "button", text: tMain("Later") },
            ],
            closeButtonText: tMain("Later"),
          }
        : {}),
    });

    let interacted = false;

    notification.on("show", () => {
      this.emitNotificationEvent({
        type: "shown",
        notificationType: "meeting-starting",
        surface: "native",
        title: reminder.title,
        eventId: reminder.eventId,
        meetingUrl: reminder.meetingUrl,
        hasSound: settings.sound,
      });
    });

    notification.on("action", (_, index) => {
      if (index === 0) {
        interacted = true;
        this.emitNotificationEvent({
          type: "action-clicked",
          notificationType: "meeting-starting",
          surface: "native",
          title: reminder.title,
          eventId: reminder.eventId,
          meetingUrl: reminder.meetingUrl,
          actionId: "take-notes",
          hasSound: settings.sound,
        });
        this.emit("notification-clicked", {
          type: "meeting-recording-start",
          eventId: reminder.eventId,
          title: reminder.title,
          meetingUrl: reminder.meetingUrl,
        });
        this.focusMainWindow();
      } else {
        interacted = true;
        this.emitNotificationEvent({
          type: "snoozed",
          notificationType: "meeting-starting",
          surface: "native",
          title: reminder.title,
          eventId: reminder.eventId,
          meetingUrl: reminder.meetingUrl,
          actionId: "later",
          hasSound: settings.sound,
        });
      }
    });

    notification.on("click", () => {
      interacted = true;
      this.emitNotificationEvent({
        type: "clicked",
        notificationType: "meeting-starting",
        surface: "native",
        title: reminder.title,
        eventId: reminder.eventId,
        meetingUrl: reminder.meetingUrl,
        hasSound: settings.sound,
      });
      this.emit("notification-clicked", {
        type: "meeting-detected",
        eventId: reminder.eventId,
        title: reminder.title,
        meetingUrl: reminder.meetingUrl,
      });
      this.focusMainWindow();
    });

    notification.on("close", () => {
      if (interacted) return;
      this.emitNotificationEvent({
        type: "dismissed",
        notificationType: "meeting-starting",
        surface: "native",
        title: reminder.title,
        eventId: reminder.eventId,
        meetingUrl: reminder.meetingUrl,
        hasSound: settings.sound,
      });
    });

    notification.show();
  }

  /**
   * Shows a generic notification
   */
  showNotification(
    title: string,
    body: string,
    options?: { silent?: boolean }
  ): void {
    const notification = new Notification({
      title,
      body,
      silent: options?.silent ?? true,
    });

    let interacted = false;

    notification.on("show", () => {
      this.emitNotificationEvent({
        type: "shown",
        notificationType: "generic",
        surface: "native",
        title,
        hasSound: !(options?.silent ?? true),
      });
    });

    notification.on("click", () => {
      interacted = true;
      this.emitNotificationEvent({
        type: "clicked",
        notificationType: "generic",
        surface: "native",
        title,
        hasSound: !(options?.silent ?? true),
      });
      this.emit("notification-clicked", { type: "generic" });
    });

    notification.on("close", () => {
      if (interacted) return;
      this.emitNotificationEvent({
        type: "dismissed",
        notificationType: "generic",
        surface: "native",
        title,
        hasSound: !(options?.silent ?? true),
      });
    });

    notification.show();
  }

  /**
   * Only items the gateway delivers right away reach here: it holds back
   * categories set to Batched or Off in Settings › Notifications.
   */
  showInboxNotification(notification: InboxNotification): void {
    const body = notification.description ?? "";
    const nativeNotification = new Notification({
      title: notification.title,
      body,
      // An agent's message names its sender under the title.
      ...(isAgentMessage(notification)
        ? { subtitle: getAgentMessageSenderLabel(notification) }
        : {}),
      silent: false,
    });
    const notificationType = this.mapInboxNotificationType(notification.type);
    const meetingId =
      notification.sourceType === "MEETING"
        ? (notification.sourceId ?? undefined)
        : undefined;

    let interacted = false;

    nativeNotification.on("show", () => {
      this.emitNotificationEvent({
        type: "shown",
        notificationType,
        surface: "native",
        title: notification.title,
        eventId: notification.id,
        meetingId,
        hasSound: true,
      });
    });

    nativeNotification.on("click", () => {
      interacted = true;
      this.emitNotificationEvent({
        type: "clicked",
        notificationType,
        surface: "native",
        title: notification.title,
        eventId: notification.id,
        meetingId,
        hasSound: true,
      });
      this.emit("notification-clicked", {
        type: meetingId ? "transcript-ready" : "inbox-notification",
        notificationId: notification.id,
        meetingId,
        actionUrl: notification.actionUrl,
        inboxType: notification.type,
      });
      // An agent's https link opens in the browser, so the app stays put.
      const opensExternally =
        isAgentMessage(notification) &&
        resolveAgentMessageAction(notification.actionUrl)?.kind === "external";
      if (!opensExternally) this.focusMainWindow();
    });

    nativeNotification.on("close", () => {
      if (interacted) return;
      this.emitNotificationEvent({
        type: "dismissed",
        notificationType,
        surface: "native",
        title: notification.title,
        eventId: notification.id,
        meetingId,
        hasSound: true,
      });
    });

    nativeNotification.show();
  }

  /**
   * Shows notification when transcript is ready
   */
  showTranscriptReady(meetingId: string, title: string): void {
    const notification = new Notification({
      title: tMain(NOTIFICATION_TITLES.TRANSCRIPT_READY),
      body: title || tMain(NOTIFICATION_BODY.UNTITLED_MEETING),
      silent: false,
    });

    let interacted = false;

    notification.on("show", () => {
      this.emitNotificationEvent({
        type: "shown",
        notificationType: "processing-complete",
        surface: "native",
        title,
        meetingId,
        hasSound: true,
      });
    });

    notification.on("click", () => {
      interacted = true;
      this.emitNotificationEvent({
        type: "clicked",
        notificationType: "processing-complete",
        surface: "native",
        title,
        meetingId,
        hasSound: true,
      });
      this.emit("notification-clicked", {
        type: "transcript-ready",
        meetingId,
      });

      this.focusMainWindow();
    });

    notification.on("close", () => {
      if (interacted) return;
      this.emitNotificationEvent({
        type: "dismissed",
        notificationType: "processing-complete",
        surface: "native",
        title,
        meetingId,
        hasSound: true,
      });
    });

    notification.show();
  }

  private focusMainWindow(): void {
    if (!this.mainWindow) {
      return;
    }
    if (this.mainWindow.isMinimized()) {
      this.mainWindow.restore();
    }
    this.mainWindow.show();
    this.mainWindow.focus();
  }

  private mapInboxNotificationType(
    type: InboxNotification["type"]
  ): NativeNotificationEvent["notificationType"] {
    switch (type) {
      case "MEETING_COMPLETED":
      case "TRANSCRIPT_READY":
        return "processing-complete";
      case "SUGGESTION_CREATED":
      case "TASK_CREATED":
      case "TASK_UPDATED":
      case "TASK_APPROVED":
        return "tickets-ready";
      case "VERCEL_DEPLOY_FAILED":
      case "VERCEL_RUNTIME_ERROR_SPIKE":
        return "error";
      default:
        return "generic";
    }
  }

  private getMeetingSourceLabel(
    meetingUrl: string | null,
    sourceApp?: string
  ): string {
    if (!meetingUrl) {
      return sourceApp || tMain("Meeting");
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
      return sourceApp || tMain("Meeting");
    }
  }

  private emitNotificationEvent(event: NativeNotificationEvent): void {
    this.emit("notification-event", event);
  }
}
