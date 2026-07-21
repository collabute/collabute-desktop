export type MeetingBotAction = "send" | "retry" | null;

export interface MeetingBotPresentation {
  label: string;
  action: MeetingBotAction;
  disabled: boolean;
  busy: boolean;
}

export function isSupportedBotMeetingUrl(
  value: string | null | undefined
): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      (url.hostname === "meet.google.com" ||
        url.hostname === "zoom.us" ||
        url.hostname.endsWith(".zoom.us"))
    );
  } catch {
    return false;
  }
}

export function getMeetingBotPresentation(
  status?: string
): MeetingBotPresentation {
  switch (status) {
    case "REQUESTED":
    case "SCHEDULED":
      return {
        label: "Notetaker scheduled",
        action: null,
        disabled: true,
        busy: false,
      };
    case "DISPATCHING":
      return { label: "Sending…", action: null, disabled: true, busy: true };
    case "ACTIVE":
      return { label: "In meeting", action: null, disabled: true, busy: false };
    case "PROCESSING":
      return {
        label: "Processing notes",
        action: null,
        disabled: true,
        busy: true,
      };
    case "COMPLETED":
      return {
        label: "Notes ready",
        action: null,
        disabled: true,
        busy: false,
      };
    case "CANCEL_REQUESTED":
      return { label: "Removing…", action: null, disabled: true, busy: true };
    case "FAILED":
    case "PARTIAL":
      return {
        label: "Retry notetaker",
        action: "retry",
        disabled: false,
        busy: false,
      };
    default:
      return {
        label: "Send notetaker",
        action: "send",
        disabled: false,
        busy: false,
      };
  }
}
