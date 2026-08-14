import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { cn } from "@renderer/lib/utils";
import { Badge } from "@renderer/components/ui/badge";
import type { Schedule } from "@shared/types";
import { resolveScheduleCoverId } from "@renderer/features/schedules/lib/routines";
import { getRoutineThumbSrc } from "@renderer/features/schedules/lib/routine-covers";
import {
  formatNextRunLabel,
  formatRelativeTime,
  formatScheduleSpec,
  getScheduleKindLabel,
  getScheduleStatusLabel,
  getScheduleStatusToneClass,
} from "@renderer/features/schedules/lib/schedule-display";

interface ScheduleListRowProps {
  schedule: Schedule;
  onClick: () => void;
}

export function ScheduleListRow({ schedule, onClick }: ScheduleListRowProps) {
  const timing = formatScheduleSpec(schedule.scheduleSpec, schedule.timezone);
  const nextRun = formatNextRunLabel(schedule);
  const metaParts = [timing, nextRun];
  if (schedule.lastRunAt) {
    metaParts.push(`Last ${formatRelativeTime(schedule.lastRunAt)}`);
  }
  const meta = metaParts.filter(Boolean).join(" · ");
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

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <p className="min-w-0 flex-1 truncate text-[13px] font-medium leading-snug text-foreground">
            {schedule.name}
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            <Badge variant="outline" className="text-[10px] font-normal">
              {getScheduleKindLabel(schedule.kind)}
            </Badge>
            <Badge
              variant="outline"
              className={cn(
                "text-[10px] font-normal",
                getScheduleStatusToneClass(schedule.status)
              )}
            >
              {getScheduleStatusLabel(schedule.status)}
            </Badge>
          </div>
        </div>
        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
          {meta}
        </p>
      </div>

      <HugeiconsIcon
        icon={ArrowRight01Icon}
        size={14}
        className="shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
      />
    </div>
  );
}
