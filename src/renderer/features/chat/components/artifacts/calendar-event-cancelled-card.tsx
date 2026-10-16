import { t } from "@renderer/lib/i18n";
import type { CalendarPreviewProvider } from "@renderer/features/chat/components/types";
import { ActionStateCard } from "./action-card-states";
import { calendarHeader } from "./calendar-event-success-card";
import type { CaldavCalendarSource } from "./calendar-provider-display";

export function CalendarEventCancelledCard({
  title,
  provider,
  action,
  calendarName,
  source,
}: {
  title?: string;
  provider?: CalendarPreviewProvider;
  action?: "create" | "update" | "delete";
  calendarName?: string;
  source?: CaldavCalendarSource;
}) {
  return (
    <ActionStateCard
      header={calendarHeader(provider, action, { calendarName, source })}
      state="cancelled"
      title={title}
      message={
        action === "delete"
          ? t("Event deletion cancelled")
          : t("Event creation cancelled")
      }
      detail={t("No changes were made.")}
    />
  );
}
