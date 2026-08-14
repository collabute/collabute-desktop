import { cn } from "@renderer/lib/utils";
import type { RoutineDefinition } from "@renderer/features/schedules/lib/routines";
import { ROUTINE_SOURCE_LABEL } from "@renderer/features/schedules/lib/routines";
import { getRoutineCoverSrc } from "@renderer/features/schedules/lib/routine-covers";
import {
  formatScheduleSpec,
  formatTrustMode,
} from "@renderer/features/schedules/lib/schedule-display";
import { RoutineCtas } from "./routine-ctas";

interface RoutineCardProps {
  routine: RoutineDefinition;
  onSelect: (routine: RoutineDefinition) => void;
  onTryNow: (routine: RoutineDefinition) => void;
  onStarted?: (scheduleId: string) => void;
}

export function RoutineCard({
  routine,
  onSelect,
  onTryNow,
  onStarted,
}: RoutineCardProps) {
  const cadence = formatScheduleSpec(routine.buildSpec());
  const sources = routine.sources
    .map((source) => ROUTINE_SOURCE_LABEL[source])
    .join(" · ");

  return (
    <article
      className={cn(
        "group flex h-full w-full flex-col overflow-hidden rounded-xl border border-border/60 bg-card/30 text-left",
        "transition-colors hover:border-border hover:bg-card/60"
      )}
    >
      <button
        type="button"
        onClick={() => onSelect(routine)}
        className={cn(
          "flex w-full flex-col text-left",
          "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        )}
      >
        <div className="aspect-[4/3] overflow-hidden bg-muted/40">
          <img
            src={getRoutineCoverSrc(routine.id)}
            alt=""
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </div>
        <div className="space-y-1 px-3 pt-3">
          <p className="text-[13px] font-medium leading-snug text-foreground">
            {routine.name}
          </p>
          <p className="text-[11px] text-muted-foreground">{cadence}</p>
          <p className="text-[11px] text-muted-foreground">{sources}</p>
          <p className="text-[11px] text-muted-foreground">
            {formatTrustMode(routine.trustMode)}
          </p>
        </div>
      </button>
      <RoutineCtas
        routine={routine}
        onTryNow={onTryNow}
        onStarted={onStarted}
        size="sm"
        fill
        className="mt-auto px-3 pb-3 pt-3"
      />
    </article>
  );
}
