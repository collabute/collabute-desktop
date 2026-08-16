import { cn } from "@renderer/lib/utils";
import type { RoutineDefinition } from "@renderer/features/schedules/lib/routines";
import { ROUTINE_SCOPE_LABEL } from "@renderer/features/schedules/lib/routines";
import {
  getRoutineCoverSrc,
  getRoutineThumbSrc,
} from "@renderer/features/schedules/lib/routine-covers";

interface RoutineCardProps {
  routine: RoutineDefinition;
  onSelect: (routine: RoutineDefinition) => void;
  featured?: boolean;
}

export function RoutineCard({
  routine,
  onSelect,
  featured = false,
}: RoutineCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(routine)}
      className={cn(
        "group flex w-full text-left",
        "rounded-xl border border-border/60 bg-card/30",
        "transition-colors hover:border-border hover:bg-card/60",
        "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
        featured ? "flex-col overflow-hidden" : "items-start gap-3 px-3 py-3"
      )}
    >
      {featured ? (
        <div className="aspect-[16/9] overflow-hidden bg-muted/40">
          <img
            src={getRoutineCoverSrc(routine.id)}
            alt=""
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </div>
      ) : (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted/80">
          <img
            src={getRoutineThumbSrc(routine.id)}
            alt=""
            className="h-full w-full object-cover"
          />
        </div>
      )}
      <div className={cn("min-w-0", featured ? "space-y-1 px-3 pb-3 pt-2.5" : "space-y-0.5")}>
        <p className="text-[13px] font-medium leading-snug text-foreground">
          {routine.name}
        </p>
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          {routine.job}
        </p>
        <p className="text-[11px] text-muted-foreground/80">
          {ROUTINE_SCOPE_LABEL[routine.scope]}
        </p>
      </div>
    </button>
  );
}
