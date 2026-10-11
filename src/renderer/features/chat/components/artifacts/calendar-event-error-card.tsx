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
      title={title ?? (action === "update" ? "Failed to update event" : "Failed to create event")}
      message={message ?? "An error occurred. Please try again."}
    />
  );
}
