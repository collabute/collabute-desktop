import { ActionStateCard } from "./action-card-states";
import { calendarHeader } from "./calendar-event-success-card";

export function CalendarEventCancelledCard({
  title,
  provider,
  action,
}: {
  title?: string;
  provider?: "google" | "outlook";
  action?: "create" | "update";
}) {
  return (
    <ActionStateCard
      header={calendarHeader(provider, action)}
      state="cancelled"
      title={title}
      message="Event creation cancelled"
      detail="No changes were made."
    />
  );
}
