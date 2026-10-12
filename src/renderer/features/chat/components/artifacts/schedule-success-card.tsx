import { t } from "@renderer/lib/i18n";
import { Clock01Icon } from "@hugeicons/core-free-icons";
import { ActionStateCard, type ActionHeaderInfo } from "./action-card-states";

export const SCHEDULE_HEADER: ActionHeaderInfo = {
  icon: Clock01Icon,
  verb: t("Start routine"),
  target: t("Routines"),
};

interface ScheduleSuccessCardProps {
  name?: string;
  onView?: () => void;
}

export function ScheduleSuccessCard({
  name,
  onView,
}: ScheduleSuccessCardProps) {
  return (
    <ActionStateCard
      header={SCHEDULE_HEADER}
      state="succeeded"
      title={name?.trim() || t("Routine")}
      message={t("Routine started")}
      actions={
        onView ? (
          <button
            type="button"
            className="rounded-md text-[12.5px] font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
            onClick={onView}
          >
            {t("View routine")}
          </button>
        ) : null
      }
    />
  );
}
