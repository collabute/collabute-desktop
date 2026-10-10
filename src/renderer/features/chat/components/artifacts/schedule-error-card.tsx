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
      title={title ?? "Failed to start routine"}
      message={message ?? "An error occurred. Please try again."}
    />
  );
}
