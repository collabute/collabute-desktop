import { t } from "@renderer/lib/i18n";
import { ActionStateCard } from "./action-card-states";
import { SCHEDULE_HEADER } from "./schedule-success-card";

export function ScheduleCancelledCard({ title }: { title?: string } = {}) {
  return (
    <ActionStateCard
      header={SCHEDULE_HEADER}
      state="cancelled"
      title={title}
      message={t("Routine cancelled")}
      detail={t("No changes were made.")}
    />
  );
}
