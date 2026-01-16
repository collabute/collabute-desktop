import { Notification, BrowserWindow } from "electron";
import { EventEmitter } from "events";
import type { StorageService } from "./storage";
import type {
  CalendarEventReminder,
  NotificationSettings,
} from "../../shared/types";
import {
  NOTIFICATION_TITLES,
  NOTIFICATION_BODY,
} from "../constants/notifications";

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
    settings: Partial<NotificationSettings>,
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

    const timeText =
      reminder.minutesUntil <= 1
        ? "starting now"
        : `in ${reminder.minutesUntil} minutes`;

    const notification = new Notification({
      title: `Meeting ${timeText}`,
      body: reminder.title,
      silent: !settings.sound,
      urgency: reminder.reminderType === "1min" ? "critical" : "normal",
    });

    notification.on("click", () => {
      this.emit("notification-clicked", {
        type: "meeting-reminder",
        eventId: reminder.eventId,
        meetingUrl: reminder.meetingUrl,
      });

      // Show main window
      if (this.mainWindow) {
        if (this.mainWindow.isMinimized()) {
          this.mainWindow.restore();
        }
        this.mainWindow.show();
        this.mainWindow.focus();
      }
    });

    notification.show();
  }

  /**
   * Shows a generic notification
   */
  showNotification(
    title: string,
    body: string,
    options?: { silent?: boolean },
  ): void {
    const notification = new Notification({
      title,
      body,
      silent: options?.silent ?? true,
    });

    notification.on("click", () => {
      this.emit("notification-clicked", { type: "generic" });
    });

    notification.show();
  }

  /**
   * Shows notification when transcript is ready
   */
  showTranscriptReady(meetingId: string, title: string): void {
    const notification = new Notification({
      title: NOTIFICATION_TITLES.TRANSCRIPT_READY,
      body: title || NOTIFICATION_BODY.UNTITLED_MEETING,
      silent: false,
    });

    notification.on("click", () => {
      this.emit("notification-clicked", {
        type: "transcript-ready",
        meetingId,
      });

      // Show and focus main window
      if (this.mainWindow) {
        if (this.mainWindow.isMinimized()) {
          this.mainWindow.restore();
        }
        this.mainWindow.show();
        this.mainWindow.focus();
      }
    });

    notification.show();
  }
}
