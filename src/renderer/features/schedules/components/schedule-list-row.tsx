import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { cn } from "@renderer/lib/utils";
import { Button } from "@renderer/components/ui/button";
import type { Schedule } from "@shared/types";
import { resolveScheduleCoverId } from "@renderer/features/schedules/lib/routines";
import { getRoutineThumbSrc } from "@renderer/features/schedules/lib/routine-covers";
import {
  extractRunReportPreview,
  formatNextRunLabel,
  formatScheduleSpec,
  isScheduleRunInFlight,
} from "@renderer/features/schedules/lib/schedule-display";

interface ScheduleListRowProps {
  schedule: Schedule;
  onClick: () => void;
  onRunNow?: (scheduleId: string) => void;
  isRunning?: boolean;
}

export function ScheduleListRow({
  schedule,
  onClick,
  onRunNow,
  isRunning = false,
}: ScheduleListRowProps) {
  const timing = formatScheduleSpec(schedule.scheduleSpec, schedule.timezone);
  const lastRun = schedule.lastRun ?? null;
  const running = isRunning || isScheduleRunInFlight(lastRun);
  const nextRun = running ? "" : formatNextRunLabel(schedule);
  const preview = lastRun ? extractRunReportPreview(lastRun.output) : null;
  const failed =
    lastRun?.status === "failed" || lastRun?.status === "error";
  const iconUrl = getRoutineThumbSrc(resolveScheduleCoverId(schedule));

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick();
        }
      }}
      className={cn(
        "group flex w-full items-center gap-3 rounded-lg px-3 py-3",
        "cursor-pointer transition-colors",
        "hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      )}
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted/80">
        <img
          src={iconUrl}
          alt=""
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate text-[13px] font-medium leading-snug text-foreground">
          {schedule.name}
        </p>
        <p className="truncate text-[11px] text-muted-foreground">
          {[timing, nextRun].filter(Boolean).join(" · ")}
        </p>
        {failed ? (
          <p className="text-[12px] text-red-400">
            {lastRun.error?.trim() || "Last run failed"}
          </p>
        ) : preview ? (
          <p className="line-clamp-2 text-[12px] leading-relaxed text-foreground/80">
            {preview}
          </p>
        ) : running ? null : (
          <p className="text-[12px] text-muted-foreground">No brief yet</p>
        )}
      </div>

      {onRunNow ? (
        running ? (
          <span
            className="inline-flex h-7 shrink-0 items-center rounded-[var(--radius)] border border-border bg-muted/60 px-2.5 text-xs font-medium text-muted-foreground"
            aria-live="polite"
          >
            Running…
          </span>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="shrink-0"
            onClick={(event) => {
              event.stopPropagation();
              onRunNow(schedule.id);
            }}
          >
            Run now
          </Button>
        )
      ) : (
        <HugeiconsIcon
          icon={ArrowRight01Icon}
          size={14}
          className="shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
        />
      )}
    </div>
  );
}
