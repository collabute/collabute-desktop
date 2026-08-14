import { useState } from "react";
import type { RoutineDefinition } from "@renderer/features/schedules/lib/routines";
import { buildCreateScheduleRequest } from "@renderer/features/schedules/lib/routines";
import { useCreateSchedule } from "@renderer/features/schedules/hooks/use-schedule-queries";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { cn } from "@renderer/lib/utils";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { ADVANCED_FEATURE_EVENTS } from "@renderer/lib/analytics/events";

interface RoutineCtasProps {
  routine: RoutineDefinition;
  onTryNow: (routine: RoutineDefinition) => void;
  onStarted?: (scheduleId: string) => void;
  onStartSuccess?: () => void;
  onBusyChange?: (busy: boolean) => void;
  size?: "default" | "sm";
  fill?: boolean;
  className?: string;
}

export function RoutineCtas({
  routine,
  onTryNow,
  onStarted,
  onStartSuccess,
  onBusyChange,
  size = "default",
  fill = false,
  className,
}: RoutineCtasProps) {
  const createSchedule = useCreateSchedule();
  const [error, setError] = useState<string | null>(null);

  const handleStart = async () => {
    setError(null);
    onBusyChange?.(true);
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
      onStartSuccess?.();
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
    } finally {
      onBusyChange?.(false);
    }
  };

  return (
    <div className={cn("space-y-2", className)}>
      {error ? <InlineNotice tone="error">{error}</InlineNotice> : null}
      <div className={cn("flex gap-2", fill ? undefined : "justify-end")}>
        <Button
          type="button"
          variant="outline"
          size={size}
          className={fill ? "min-w-0 flex-1" : undefined}
          onClick={() => onTryNow(routine)}
          disabled={createSchedule.isPending}
        >
          Try with my data
        </Button>
        <Button
          type="button"
          size={size}
          className={fill ? "min-w-0 flex-1" : undefined}
          onClick={() => void handleStart()}
          disabled={createSchedule.isPending}
          aria-busy={createSchedule.isPending}
        >
          {createSchedule.isPending ? "Starting…" : "Start routine"}
        </Button>
      </div>
    </div>
  );
}
