import { t } from "@renderer/lib/i18n";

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
        label: t("Notetaker scheduled"),
        action: null,
        disabled: true,
        busy: false,
      };
    case "DISPATCHING":
      return { label: t("Sending…"), action: null, disabled: true, busy: true };
    case "ACTIVE":
      return {
        label: t("In meeting"),
        action: null,
        disabled: true,
        busy: false,
      };
    case "PROCESSING":
      return {
        label: t("Processing notes"),
        action: null,
        disabled: true,
        busy: true,
      };
    case "COMPLETED":
      return {
        label: t("Notes ready"),
        action: null,
        disabled: true,
        busy: false,
      };
    case "CANCEL_REQUESTED":
      return {
        label: t("Removing…"),
        action: null,
        disabled: true,
        busy: true,
      };
    case "FAILED":
    case "PARTIAL":
      return {
        label: t("Retry notetaker"),
        action: "retry",
        disabled: false,
        busy: false,
      };
    default:
      return {
        label: t("Send notetaker"),
        action: "send",
        disabled: false,
        busy: false,
      };
  }
}
