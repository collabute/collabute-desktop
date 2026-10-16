import { t } from "@renderer/lib/i18n";
import type { CalendarPreviewProvider } from "@renderer/features/chat/components/types";
import {
  PropChip,
  PropList,
} from "@renderer/features/chat/components/chat-card";
import { ActionStateCard } from "./action-card-states";
import { calendarHeader } from "./calendar-event-success-card";
import type { CaldavCalendarSource } from "./calendar-provider-display";

interface CalendarEventErrorCardProps {
  message?: string;
  title?: string;
  provider?: CalendarPreviewProvider;
  action?: "create" | "update" | "delete";
  calendarName?: string;
  source?: CaldavCalendarSource;
  /** "Which calendar?" / "calendar not found": the calendars to pick from. */
  calendars?: string[];
}

export function CalendarEventErrorCard({
  message,
  title,
  provider,
  action,
  calendarName,
  source,
  calendars,
}: CalendarEventErrorCardProps) {
  const choices = (calendars ?? []).map((name) => name.trim()).filter(Boolean);
  return (
    <ActionStateCard
      header={calendarHeader(provider, action, { calendarName, source })}
      state="failed"
      title={
        title ??
        (action === "update"
          ? t("Failed to update event")
          : action === "delete"
            ? t("Failed to delete event")
            : t("Failed to create event"))
      }
      message={message ?? t("An error occurred. Please try again.")}
    >
      {choices.length > 0 ? (
        <div className="mt-2">
          <p className="text-xs text-chat-faint">
            {t("Tell the assistant which calendar to use:")}
          </p>
          <PropList aria-label={t("Available calendars")}>
            {choices.map((name) => (
              <PropChip key={name}>{name}</PropChip>
            ))}
          </PropList>
        </div>
      ) : null}
    </ActionStateCard>
  );
}
