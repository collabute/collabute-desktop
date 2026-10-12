import { t } from "@renderer/lib/i18n";
import { ActionStateCard } from "./action-card-states";
import { SCHEDULE_HEADER } from "./schedule-success-card";

interface ScheduleErrorCardProps {
  message?: string;
  title?: string;
}

export function ScheduleErrorCard({ message, title }: ScheduleErrorCardProps) {
  return (
    <ActionStateCard
      header={SCHEDULE_HEADER}
      state="failed"
      title={title ?? t("Failed to start routine")}
      message={message ?? t("An error occurred. Please try again.")}
    />
  );
}
