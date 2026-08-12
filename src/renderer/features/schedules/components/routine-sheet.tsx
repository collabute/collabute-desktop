import { useState } from "react";
import type { RoutineDefinition } from "@renderer/features/schedules/lib/routines";
import {
  ROUTINE_SOURCE_LABEL,
  buildCreateScheduleRequest,
} from "@renderer/features/schedules/lib/routines";
import { getRoutineCoverSrc } from "@renderer/features/schedules/lib/routine-covers";
import {
  formatScheduleSpec,
  formatTrustMode,
} from "@renderer/features/schedules/lib/schedule-display";
import { useCreateSchedule } from "@renderer/features/schedules/hooks/use-schedule-queries";
import { Button } from "@renderer/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { ADVANCED_FEATURE_EVENTS } from "@renderer/lib/analytics/events";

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
  const createSchedule = useCreateSchedule();
  const [error, setError] = useState<string | null>(null);

  if (!routine) return null;

  const cadence = formatScheduleSpec(routine.buildSpec());
  const sources = routine.sources
    .map((source) => ROUTINE_SOURCE_LABEL[source])
    .join(" · ");

  const handleStart = async () => {
    setError(null);
    try {
      const schedule = await createSchedule.mutateAsync(
        buildCreateScheduleRequest(routine)
      );
      trackEvent(ADVANCED_FEATURE_EVENTS.AUTOMATION_CREATED, {
        source: "routine_catalog",
        routineId: routine.id,
        kind: routine.kind,
        trustMode: routine.trustMode,
      });
      onOpenChange(false);
      onStarted?.(schedule.id);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Couldn't start this routine";
      setError(message);
      trackEvent(ADVANCED_FEATURE_EVENTS.AUTOMATION_FAILED, {
        source: "routine_catalog",
        routineId: routine.id,
        error: message,
      });
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (createSchedule.isPending && !nextOpen) return;
        if (!nextOpen) setError(null);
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

          {error ? <InlineNotice tone="error">{error}</InlineNotice> : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onTryNow(routine)}
              disabled={createSchedule.isPending}
            >
              Try with my data
            </Button>
            <Button
              type="button"
              onClick={() => void handleStart()}
              disabled={createSchedule.isPending}
              aria-busy={createSchedule.isPending}
            >
              {createSchedule.isPending ? "Starting…" : "Start routine"}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
