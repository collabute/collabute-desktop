import { useState } from "react";
import type { RoutineDefinition } from "@renderer/features/schedules/lib/routines";
import { ROUTINE_SOURCE_LABEL } from "@renderer/features/schedules/lib/routines";
import { getRoutineCoverSrc } from "@renderer/features/schedules/lib/routine-covers";
import {
  formatScheduleSpec,
  formatTrustMode,
} from "@renderer/features/schedules/lib/schedule-display";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { RoutineCtas } from "./routine-ctas";

interface RoutineSheetProps {
  routine: RoutineDefinition | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTryNow: (routine: RoutineDefinition) => void;
  onStarted?: (scheduleId: string) => void;
}

export function RoutineSheet({
  routine,
  open,
  onOpenChange,
  onTryNow,
  onStarted,
}: RoutineSheetProps) {
  const [isStarting, setIsStarting] = useState(false);

  if (!routine) return null;

  const cadence = formatScheduleSpec(routine.buildSpec());
  const sources = routine.sources
    .map((source) => ROUTINE_SOURCE_LABEL[source])
    .join(" · ");

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isStarting && !nextOpen) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-w-[420px] overflow-hidden p-0">
        <div className="aspect-[4/3] overflow-hidden bg-muted/40">
          <img
            src={getRoutineCoverSrc(routine.id)}
            alt=""
            className="h-full w-full object-cover"
          />
        </div>
        <div className="space-y-4 p-5">
          <DialogHeader>
            <DialogTitle>{routine.name}</DialogTitle>
            <DialogDescription>{routine.description}</DialogDescription>
          </DialogHeader>

          <div className="space-y-1 text-[12px] text-muted-foreground">
            <p>{cadence}</p>
            <p>{sources}</p>
            <p>{formatTrustMode(routine.trustMode)}</p>
          </div>

          <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2.5">
            <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Sample brief
            </p>
            <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-foreground/90">
              {routine.sampleBrief}
            </p>
          </div>

          <RoutineCtas
            routine={routine}
            onTryNow={onTryNow}
            onStarted={onStarted}
            onStartSuccess={() => onOpenChange(false)}
            onBusyChange={setIsStarting}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
