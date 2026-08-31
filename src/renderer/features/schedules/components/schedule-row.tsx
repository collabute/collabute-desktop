import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  CalendarClockIcon,
  Chat01Icon,
  Video02Icon,
} from "@hugeicons/core-free-icons";
import type { Schedule } from "@shared/types";
import { cn } from "@renderer/lib/utils";
import {
  formatRelativeTime,
  formatScheduleSpec,
} from "../lib/schedule-spec-format";
import {
  scheduleSourceLabel,
  scheduleStatusLabel,
} from "../lib/schedules-listing";

interface ScheduleRowProps {
  schedule: Schedule;
  onSelect: (scheduleId: string) => void;
}

const STATUS_PILL: Record<Schedule["status"], string> = {
  active: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  paused: "bg-muted text-muted-foreground",
  completed: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  failed: "bg-red-500/15 text-red-600 dark:text-red-400",
};

function SourceIcon({ source }: { source: Schedule["source"] }) {
  if (source === "meeting") {
    return (
      <HugeiconsIcon icon={Video02Icon} size={12} className="text-muted-foreground" />
    );
  }
  if (source === "chat") {
    return (
      <HugeiconsIcon icon={Chat01Icon} size={12} className="text-muted-foreground" />
    );
  }
  return (
    <HugeiconsIcon
      icon={CalendarClockIcon}
      size={12}
      className="text-muted-foreground"
    />
  );
}

export function ScheduleRow({ schedule, onSelect }: ScheduleRowProps) {
  const nextLabel =
    schedule.status === "paused" || schedule.status === "completed"
      ? "—"
      : formatRelativeTime(schedule.nextRunAt);

  return (
    <button
      type="button"
      onClick={() => onSelect(schedule.id)}
      className={cn(
        "group flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left",
        "hover:bg-muted/50 transition-colors"
      )}
    >
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted/60">
        <HugeiconsIcon
          icon={CalendarClockIcon}
          size={18}
          className="text-foreground/70"
        />
      </div>

      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-2">
          <span className="truncate text-[13px] font-medium text-foreground">
            {schedule.name}
          </span>
          <span
            className={cn(
              "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
              STATUS_PILL[schedule.status]
            )}
          >
            {scheduleStatusLabel(schedule.status)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
          <span className="truncate">
            {formatScheduleSpec(schedule.scheduleSpec, schedule.timezone)}
          </span>
          <span className="text-border">·</span>
          <span className="inline-flex items-center gap-1">
            <SourceIcon source={schedule.source} />
            {scheduleSourceLabel(schedule.source)}
          </span>
        </div>
      </div>

      <div className="shrink-0 text-right text-[11px] text-muted-foreground">
        <div>
          Next <span className="text-foreground/80">{nextLabel}</span>
        </div>
        <div className="mt-0.5">
          Last{" "}
          <span className="text-foreground/70">
            {formatRelativeTime(schedule.lastRunAt)}
          </span>
        </div>
      </div>
    </button>
  );
}
