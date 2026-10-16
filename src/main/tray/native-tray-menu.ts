import type { MenuItemConstructorOptions } from "electron";
import type {
  CalendarEvent,
  RecordingStatus,
  UiPreferences,
} from "../../shared/types";
import { getMainIntlLocale, getMainLanguage, tMain } from "../i18n";

export interface TrayMenuContext {
  recordingState: {
    status: RecordingStatus;
    meetingName: string | null;
    elapsedSeconds: number;
  };
  calendarEvents: CalendarEvent[];
  updateStatus: {
    status: string;
    version?: string;
  };
  appVersion: string;
  preferences: UiPreferences | null;
  onOpenApp: () => void;
  onOpenSettings: () => void;
  onStartRecording: () => void;
  onPauseRecording: () => void;
  onResumeRecording: () => void;
  onStopRecording: () => void;
  onOpenMeeting: (
    eventId: string,
    title: string,
    meetingUrl: string | null,
    startTime: string,
    endTime: string
  ) => void;
  onCheckForUpdates: () => void;
  onToggleHideToTray: () => void;
  onQuit: () => void;
}

export function formatElapsedTime(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  if (hours > 0) {
    return [hours, minutes, remainingSeconds]
      .map((part) => String(part).padStart(2, "0"))
      .join(":");
  }

  return [minutes, remainingSeconds]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

function formatEventTime(startTime: string): string {
  const date = new Date(startTime);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleTimeString(getMainIntlLocale(), {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Second line for booked events: "Booked via Calendly · Jane Doe". */
export function formatTrayBookingLine(event: CalendarEvent): string | null {
  const booking = event.booking;
  if (!booking) return null;
  const source = booking.provider === "calcom" ? "Cal.com" : "Calendly";
  const invitee = (booking.invitees ?? [])
    .map((entry) => entry.name?.trim() || entry.email.trim())
    .find(Boolean);
  return invitee
    ? tMain("Booked via {source} · {name}", { source, name: invitee })
    : tMain("Booked via {source}", { source });
}

function formatUpdateLabel(context: TrayMenuContext): string {
  switch (context.updateStatus.status) {
    case "checking":
      return tMain("Checking for Updates…");
    case "available":
      return context.updateStatus.version
        ? tMain("Install Update {version}", {
            version: context.updateStatus.version,
          })
        : tMain("Install Update");
    case "downloading":
      return tMain("Downloading Update…");
    case "downloaded":
      return tMain("Restart to Install Update");
    default:
      return tMain("Check for Updates…");
  }
}

export function getRecordingStatusLabel(
  context: TrayMenuContext
): string | null {
  const { status, meetingName, elapsedSeconds } = context.recordingState;
  const name = meetingName?.trim() || tMain("Meeting");
  const elapsed = formatElapsedTime(elapsedSeconds);

  if (status === "starting") {
    return tMain("Starting {name}…", { name });
  }
  if (status === "recording") {
    return tMain("● {name} — {elapsed}", { name, elapsed });
  }
  if (status === "paused") {
    return tMain("Paused · {name} — {elapsed}", { name, elapsed });
  }
  if (status === "stopping") {
    return tMain("Stopping {name}…", { name });
  }

  return null;
}

export function buildNativeTrayMenuTemplate(
  context: TrayMenuContext
): MenuItemConstructorOptions[] {
  const template: MenuItemConstructorOptions[] = [];
  const recordingLabel = getRecordingStatusLabel(context);

  if (recordingLabel) {
    template.push({
      id: "recording-status",
      label: recordingLabel,
      click: context.onOpenApp,
    });

    if (context.recordingState.status === "recording") {
      template.push({
        id: "recording-toggle",
        label: tMain("Pause Recording"),
        click: context.onPauseRecording,
      });
    } else if (context.recordingState.status === "paused") {
      template.push({
        id: "recording-toggle",
        label: tMain("Resume Recording"),
        click: context.onResumeRecording,
      });
    }

    if (
      context.recordingState.status === "recording" ||
      context.recordingState.status === "paused"
    ) {
      template.push({
        id: "stop-recording",
        label: tMain("Stop Recording"),
        click: context.onStopRecording,
      });
    }
  } else {
    template.push({
      id: "start-recording",
      label: tMain("Record Meeting"),
      click: context.onStartRecording,
    });
  }

  if (context.calendarEvents.length > 0) {
    template.push(
      { type: "separator" },
      {
        id: "upcoming-meetings",
        label: tMain("Upcoming Meetings"),
        submenu: context.calendarEvents.map((event) => {
          const eventTime = formatEventTime(event.startTime);
          const title = event.title || tMain("Untitled meeting");
          const bookingLine = formatTrayBookingLine(event);
          return {
            label: eventTime
              ? tMain("{title} — {time}", { title, time: eventTime })
              : title,
            ...(bookingLine ? { sublabel: bookingLine } : {}),
            click: () =>
              context.onOpenMeeting(
                event.id,
                event.title,
                event.meetingUrl,
                event.startTime,
                event.endTime
              ),
          };
        }),
      }
    );
  }

  template.push(
    { type: "separator" },
    {
      id: "open-app",
      label: tMain("Open Collabute"),
      click: context.onOpenApp,
    },
    {
      id: "open-settings",
      label: tMain("Settings…"),
      click: context.onOpenSettings,
    },
    { type: "separator" },
    {
      id: "check-for-updates",
      label: formatUpdateLabel(context),
      click: context.onCheckForUpdates,
    },
    {
      id: "hide-to-tray",
      label: tMain("Hide to Tray on Close"),
      type: "checkbox",
      checked: context.preferences?.hideToTrayOnClose ?? true,
      click: context.onToggleHideToTray,
    },
    { type: "separator" },
    {
      id: "quit",
      label: tMain("Quit Collabute"),
      click: context.onQuit,
    }
  );

  return template;
}

export function getNativeTrayMenuSignature(context: TrayMenuContext): string {
  return JSON.stringify({
    language: getMainLanguage(),
    recordingStatus: context.recordingState.status,
    meetingName: context.recordingState.meetingName,
    calendarEvents: context.calendarEvents.map((event) => ({
      id: event.id,
      title: event.title,
      startTime: event.startTime,
      endTime: event.endTime,
      meetingUrl: event.meetingUrl,
      booking: formatTrayBookingLine(event),
    })),
    updateStatus: context.updateStatus,
    appVersion: context.appVersion,
    hideToTrayOnClose: context.preferences?.hideToTrayOnClose ?? true,
  });
}
