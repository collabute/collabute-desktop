import { getIntlLocale, t } from "@renderer/lib/i18n";
import {
  ChatCardLink,
  ChatCardMeta,
} from "@renderer/features/chat/components/chat-card";
import { ActionStateCard } from "./action-card-states";

interface CalendarEventSuccessCardProps {
  event?: {
    id?: string;
    htmlLink?: string;
    webLink?: string;
    summary?: string;
    subject?: string;
    start?: { dateTime?: string; date?: string };
    end?: { dateTime?: string; date?: string };
  };
  title?: string;
  action?: "create" | "update";
  provider?: "google" | "outlook";
}

function formatEventTime(
  start?: { dateTime?: string; date?: string },
  end?: { dateTime?: string; date?: string }
): string {
  const startStr = start?.dateTime ?? start?.date;
  const endStr = end?.dateTime ?? end?.date;
  if (!startStr || !endStr) return "";
  const s = new Date(startStr);
  const e = new Date(endStr);
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return "";
  return `${s.toLocaleString(getIntlLocale(), {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })} – ${e.toLocaleString(getIntlLocale(), {
    hour: "numeric",
    minute: "2-digit",
  })}`;
}

export function calendarHeader(
  provider: "google" | "outlook" | undefined,
  action: "create" | "update" | undefined
) {
  const google = provider === "google";
  return {
    provider: google ? "google_calendar" : "outlook",
    verb: action === "update" ? t("Update event") : t("Create event"),
    target: google ? "Google Calendar" : "Outlook Calendar",
  };
}

export function CalendarEventSuccessCard({
  event,
  title,
  action = "create",
  provider = "outlook",
}: CalendarEventSuccessCardProps) {
  const timeStr = formatEventTime(event?.start, event?.end);
  const calendarUrl = event?.webLink ?? event?.htmlLink;

  return (
    <ActionStateCard
      header={calendarHeader(provider, action)}
      state="succeeded"
      title={event?.subject ?? event?.summary ?? title ?? t("Calendar event")}
      message={action === "update" ? t("Event updated") : t("Event created")}
      actions={
        calendarUrl ? (
          <ChatCardLink href={calendarUrl}>
            {provider === "google"
              ? t("View in Google Calendar")
              : t("View in Outlook Calendar")}
          </ChatCardLink>
        ) : null
      }
    >
      {timeStr ? (
        <ChatCardMeta className="mt-0.5">{timeStr}</ChatCardMeta>
      ) : null}
    </ActionStateCard>
  );
}
