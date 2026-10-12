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
  if (featured) {
    return (
      <button
        type="button"
        onClick={() => onSelect(routine)}
        className="group flex w-full flex-col overflow-hidden rounded-[18px] border border-border bg-card text-start transition-colors duration-[var(--motion-fast)] hover:border-foreground/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <div className="relative aspect-[16/10] overflow-hidden bg-muted/40">
          <img
            src={getRoutineCoverSrc(routine.id)}
            alt=""
            className="h-full w-full object-cover transition-transform duration-500 ease-[var(--ease-settle)] group-hover:scale-[1.035]"
          />
          <span className="absolute start-3 top-3 inline-flex h-5 items-center rounded-full bg-black/45 px-2 text-micro font-medium uppercase tracking-[0.08em] text-white/85 backdrop-blur-md">
            {ROUTINE_SCOPE_LABEL[routine.scope]}
          </span>
        </div>
        <div className="space-y-1.5 px-4 pb-4 pt-3.5">
          <p className="font-display text-[19px] leading-tight tracking-[-0.015em] text-foreground">
            {routine.name}
          </p>
          <p className="text-[12.5px] leading-5 text-muted-foreground">
            {routine.job}
          </p>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onSelect(routine)}
      className={cn(
        "group flex w-full items-center gap-3.5 border-b border-border px-4 py-3 text-start last:border-b-0",
        "transition-colors duration-[var(--motion-fast)] hover:bg-foreground/[0.025]",
        "focus-visible:bg-foreground/[0.04] focus-visible:outline-none"
      )}
    >
      <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-muted/80">
        <img
          src={getRoutineThumbSrc(routine.id)}
          alt=""
          className="h-full w-full object-cover"
        />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium leading-5 text-foreground">
          {routine.name}
        </p>
        <p className="truncate text-[12.5px] leading-5 text-muted-foreground">
          {routine.job}
        </p>
      </div>
      <span className="shrink-0 text-xs text-muted-foreground">
        {ROUTINE_SCOPE_LABEL[routine.scope]}
      </span>
    </button>
  );
}
