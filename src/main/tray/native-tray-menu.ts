import type { MenuItemConstructorOptions } from "electron";
import type {
  CalendarEvent,
  RecordingStatus,
  UiPreferences,
} from "../../shared/types";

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

  return date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatUpdateLabel(context: TrayMenuContext): string {
  switch (context.updateStatus.status) {
    case "checking":
      return "Checking for Updates…";
    case "available":
      return context.updateStatus.version
        ? `Install Update ${context.updateStatus.version}`
        : "Install Update";
    case "downloading":
      return "Downloading Update…";
    case "downloaded":
      return "Restart to Install Update";
    default:
      return "Check for Updates…";
  }
}

export function getRecordingStatusLabel(
  context: TrayMenuContext
): string | null {
  const { status, meetingName, elapsedSeconds } = context.recordingState;
  const name = meetingName?.trim() || "Meeting";
  const elapsed = formatElapsedTime(elapsedSeconds);

  if (status === "starting") {
    return `Starting ${name}…`;
  }
  if (status === "recording") {
    return `● ${name} — ${elapsed}`;
  }
  if (status === "paused") {
    return `Paused · ${name} — ${elapsed}`;
  }
  if (status === "stopping") {
    return `Stopping ${name}…`;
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
        label: "Pause Recording",
        click: context.onPauseRecording,
      });
    } else if (context.recordingState.status === "paused") {
      template.push({
        id: "recording-toggle",
        label: "Resume Recording",
        click: context.onResumeRecording,
      });
    }

    if (
      context.recordingState.status === "recording" ||
      context.recordingState.status === "paused"
    ) {
      template.push({
        id: "stop-recording",
        label: "Stop Recording",
        click: context.onStopRecording,
      });
    }
  } else {
    template.push({
      id: "start-recording",
      label: "Record Meeting",
      click: context.onStartRecording,
    });
  }

  if (context.calendarEvents.length > 0) {
    template.push(
      { type: "separator" },
      {
        id: "upcoming-meetings",
        label: "Upcoming Meetings",
        submenu: context.calendarEvents.map((event) => {
          const eventTime = formatEventTime(event.startTime);
          return {
            label: eventTime
              ? `${event.title || "Untitled meeting"} — ${eventTime}`
              : event.title || "Untitled meeting",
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
      label: "Open Collabute",
      click: context.onOpenApp,
    },
    {
      id: "open-settings",
      label: "Settings…",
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
      label: "Hide to Tray on Close",
      type: "checkbox",
      checked: context.preferences?.hideToTrayOnClose ?? true,
      click: context.onToggleHideToTray,
    },
    { type: "separator" },
    {
      id: "quit",
      label: "Quit Collabute",
      click: context.onQuit,
    }
  );

  return template;
}

export function getNativeTrayMenuSignature(context: TrayMenuContext): string {
  return JSON.stringify({
    recordingStatus: context.recordingState.status,
    meetingName: context.recordingState.meetingName,
    calendarEvents: context.calendarEvents.map((event) => ({
      id: event.id,
      title: event.title,
      startTime: event.startTime,
      endTime: event.endTime,
      meetingUrl: event.meetingUrl,
    })),
    updateStatus: context.updateStatus,
    appVersion: context.appVersion,
    hideToTrayOnClose: context.preferences?.hideToTrayOnClose ?? true,
  });
}
