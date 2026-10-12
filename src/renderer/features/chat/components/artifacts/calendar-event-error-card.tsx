import { t } from "@renderer/lib/i18n";
import { ActionStateCard } from "./action-card-states";
import { calendarHeader } from "./calendar-event-success-card";

interface CalendarEventErrorCardProps {
  message?: string;
  title?: string;
  provider?: "google" | "outlook";
  action?: "create" | "update";
}

export function CalendarEventErrorCard({
  message,
  title,
  provider,
  action,
}: CalendarEventErrorCardProps) {
  return (
    <ActionStateCard
      header={calendarHeader(provider, action)}
      state="failed"
      title={
        title ??
        (action === "update"
          ? t("Failed to update event")
          : t("Failed to create event"))
      }
      message={message ?? t("An error occurred. Please try again.")}
    />
  );
}
