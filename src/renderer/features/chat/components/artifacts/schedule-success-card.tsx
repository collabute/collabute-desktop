import { Clock01Icon } from "@hugeicons/core-free-icons";
import { ActionStateCard, type ActionHeaderInfo } from "./action-card-states";

export const SCHEDULE_HEADER: ActionHeaderInfo = {
  icon: Clock01Icon,
  verb: "Start routine",
  target: "Routines",
};

interface ScheduleSuccessCardProps {
  name?: string;
  onView?: () => void;
}

export function ScheduleSuccessCard({ name, onView }: ScheduleSuccessCardProps) {
  return (
    <ActionStateCard
      header={SCHEDULE_HEADER}
      state="succeeded"
      title={name?.trim() || "Routine"}
      message="Routine started"
      actions={
        onView ? (
          <button
            type="button"
            className="rounded-md text-[12.5px] font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
            onClick={onView}
          >
            View routine
          </button>
        ) : null
      }
    />
  );
}
