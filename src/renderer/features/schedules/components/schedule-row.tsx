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
import { t } from "@renderer/lib/i18n";

interface ScheduleRowProps {
  schedule: Schedule;
  onSelect: (scheduleId: string) => void;
}

const STATUS_PILL: Record<Schedule["status"], string> = {
  active: "bg-[var(--tone-mint)]/15 text-[var(--tone-mint)]",
  paused: "bg-muted text-muted-foreground",
  completed: "bg-[var(--tone-sky)]/15 text-[var(--tone-sky)]",
  failed: "bg-[var(--tone-rose)]/15 text-[var(--tone-rose)]",
};

function SourceIcon({ source }: { source: Schedule["source"] }) {
  if (source === "meeting") {
    return (
      <HugeiconsIcon
        icon={Video02Icon}
        size={12}
        className="text-muted-foreground"
      />
    );
  }
  if (source === "chat") {
    return (
      <HugeiconsIcon
        icon={Chat01Icon}
        size={12}
        className="text-muted-foreground"
      />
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
  const [nextBefore, nextAfter = ""] = t("Next {time}").split("{time}");
  const [lastBefore, lastAfter = ""] = t("Last {time}").split("{time}");

  return (
    <button
      type="button"
      onClick={() => onSelect(schedule.id)}
      className={cn(
        "group flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-start",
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
          <span
            dir="auto"
            className="truncate text-small font-medium text-foreground"
          >
            {schedule.name}
          </span>
          <span
            className={cn(
              "shrink-0 rounded-full px-1.5 py-0.5 text-micro font-medium",
              STATUS_PILL[schedule.status]
            )}
          >
            {scheduleStatusLabel(schedule.status)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-caption text-muted-foreground">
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

      <div className="shrink-0 text-end text-caption text-muted-foreground">
        <div>
          {nextBefore}
          <span className="text-foreground/80">{nextLabel}</span>
          {nextAfter}
        </div>
        <div className="mt-0.5">
          {lastBefore}
          <span className="text-foreground/70">
            {formatRelativeTime(schedule.lastRunAt)}
          </span>
          {lastAfter}
        </div>
      </div>
    </button>
  );
}
