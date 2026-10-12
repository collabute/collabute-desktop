import { useState } from "react";
import type { RoutineDefinition } from "@renderer/features/schedules/lib/routines";
import { buildCreateScheduleRequest } from "@renderer/features/schedules/lib/routines";
import {
  useCreateSchedule,
  useRunScheduleNow,
} from "@renderer/features/schedules/hooks/use-schedule-queries";
import { formatScheduleSpec } from "@renderer/features/schedules/lib/schedule-display";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { cn } from "@renderer/lib/utils";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { ADVANCED_FEATURE_EVENTS } from "@renderer/lib/analytics/events";
import { t } from "@renderer/lib/i18n";

interface RoutineCtasProps {
  routine: RoutineDefinition;
  onStarted?: (scheduleId: string) => void;
  onStartSuccess?: () => void;
  onBusyChange?: (busy: boolean) => void;
  className?: string;
}

export function RoutineCtas({
  routine,
  onStarted,
  onStartSuccess,
  onBusyChange,
  className,
}: RoutineCtasProps) {
  const createSchedule = useCreateSchedule();
  const runNow = useRunScheduleNow();
  const [error, setError] = useState<string | null>(null);
  const cadence = formatScheduleSpec(routine.buildSpec());
  const busy = createSchedule.isPending || runNow.isPending;

  const handleKeepRunning = async () => {
    setError(null);
    onBusyChange?.(true);
    try {
      const schedule = await createSchedule.mutateAsync(
        buildCreateScheduleRequest(routine)
      );
      try {
        await runNow.mutateAsync(schedule.id);
      } catch {
        // Cron will still pick it up if run-now is unavailable.
      }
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
        err instanceof Error ? err.message : t("Couldn't keep this running");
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
      <p className="text-caption text-muted-foreground">
        {t("{cadence} · Inbox", { cadence })}
      </p>
      <Button
        type="button"
        className="h-10 w-full rounded-full"
        onClick={() => void handleKeepRunning()}
        disabled={busy}
        aria-busy={busy}
      >
        {busy ? t("Saving…") : t("Keep running")}
      </Button>
    </div>
  );
}
