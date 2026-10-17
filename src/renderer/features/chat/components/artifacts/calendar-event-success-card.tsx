import { getIntlLocale, t } from "@renderer/lib/i18n";
import {
  ChatCardLink,
  ChatCardMeta,
} from "@renderer/features/chat/components/chat-card";
import type { CalendarPreviewProvider } from "@renderer/features/chat/components/types";
import { ActionStateCard } from "./action-card-states";
import {
  DEFAULT_CALDAV_SOURCE,
  caldavTarget,
  type CaldavCalendarSource,
} from "./calendar-provider-display";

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
  provider?: CalendarPreviewProvider;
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
  provider: CalendarPreviewProvider | undefined,
  action: "create" | "update" | "delete" | undefined,
  caldav?: { calendarName?: string; source?: CaldavCalendarSource }
) {
  const verb =
    action === "update"
      ? t("Update event")
      : action === "delete"
        ? t("Delete event")
        : t("Create event");
  if (provider === "caldav") {
    const source = caldav?.source ?? DEFAULT_CALDAV_SOURCE;
    return {
      provider: source.logo,
      verb,
      target: caldavTarget(action, caldav?.calendarName, source),
    };
  }
  const google = provider === "google";
  return {
    provider: google ? "google_calendar" : "outlook",
    verb,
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
