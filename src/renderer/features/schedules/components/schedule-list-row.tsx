import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { cn } from "@renderer/lib/utils";
import type { Schedule } from "@shared/types";
import { resolveScheduleCoverId } from "@renderer/features/schedules/lib/routines";
import { getRoutineThumbSrc } from "@renderer/features/schedules/lib/routine-covers";
import {
  extractRunReportPreview,
  formatNextRunLabel,
  formatScheduleSpec,
  isScheduleRunInFlight,
} from "@renderer/features/schedules/lib/schedule-display";
import { t } from "@renderer/lib/i18n";
import { useRowContextMenu } from "@renderer/lib/ui/native-context-menu";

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
  const failed = lastRun?.status === "failed" || lastRun?.status === "error";
  const iconUrl = getRoutineThumbSrc(resolveScheduleCoverId(schedule));
  const { menuOpen, onContextMenu } = useRowContextMenu();

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onContextMenu={(event) =>
        onContextMenu(event, [
          { id: "open", label: t("Open"), run: onClick },
          onRunNow && {
            id: "run",
            label: t("Run Now"),
            enabled: !running,
            run: () => onRunNow(schedule.id),
          },
        ])
      }
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick();
        }
      }}
      className={cn(
        "group flex w-full items-center gap-3.5 border-b border-border px-4 py-3.5 last:border-b-0",
        "transition-colors duration-[var(--motion-fast)]",
        "hover:bg-foreground/[0.025] focus-visible:bg-foreground/[0.04] focus-visible:outline-none",
        menuOpen && "bg-foreground/[0.04]"
      )}
    >
      <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-muted/80">
        <img
          src={iconUrl}
          alt=""
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <p
          dir="auto"
          className="truncate text-[14px] font-medium leading-5 text-foreground"
        >
          {schedule.name}
        </p>
        <p className="truncate font-mono text-caption text-muted-foreground">
          {[timing, nextRun].filter(Boolean).join(" · ")}
        </p>
        {failed ? (
          <p className="text-[12.5px] text-destructive">
            {lastRun.error?.trim() || t("Last run failed")}
          </p>
        ) : preview ? (
          <p
            dir="auto"
            className="line-clamp-2 text-[12.5px] leading-5 text-foreground/80"
          >
            {preview}
          </p>
        ) : running ? null : (
          <p className="text-[12.5px] text-muted-foreground">
            {t("No brief yet")}
          </p>
        )}
      </div>

      {onRunNow ? (
        running ? (
          <span
            className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-accent/10 px-3 text-[11.5px] font-medium text-lavender"
            aria-live="polite"
          >
            <span className="size-1.5 animate-pulse rounded-full bg-lavender" />
            {t("Running…")}
          </span>
        ) : (
          <button
            type="button"
            className="inline-flex h-7 shrink-0 items-center rounded-full border border-border px-3 text-[11.5px] font-medium text-foreground transition-colors hover:border-foreground/25"
            onClick={(event) => {
              event.stopPropagation();
              onRunNow(schedule.id);
            }}
          >
            {t("Run now")}
          </button>
        )
      ) : (
        <HugeiconsIcon
          icon={ArrowRight01Icon}
          size={14}
          className="shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 rtl:-scale-x-100"
        />
      )}
    </div>
  );
}
