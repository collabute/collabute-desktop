import { useMemo, type CSSProperties } from "react";
import type { CalendarEvent } from "@shared/types";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import {
  chooseDayTimeline,
  formatDuration,
  type DayTimelineBlock,
} from "../lib/day-timeline";

const LANE_HEIGHT = 32;
const LANE_GAP = 10;
const NOW_LABEL_SPACE = 22;

const formatClock = (date: Date) =>
  date.toLocaleTimeString(getIntlLocale(), {
    hour: "numeric",
    minute: "2-digit",
  });
const formatHour = (date: Date) =>
  date.toLocaleTimeString(getIntlLocale(), { hour: "numeric" });
const shortClockFormat = new Intl.DateTimeFormat(getIntlLocale(), {
  hour: "numeric",
  minute: "2-digit",
});
/** Start time without the AM/PM suffix; the ruler below already says it. */
const formatShortClock = (date: Date) =>
  shortClockFormat
    .formatToParts(date)
    .filter((part) => part.type !== "dayPeriod")
    .map((part) => part.value)
    .join("")
    .trim();

const BAR_TONES: Record<DayTimelineBlock["state"], string> = {
  past: "bg-foreground/15",
  live: "bg-accent",
  next: "bg-accent",
  upcoming: "bg-accent/45",
};

const LABEL_TONES: Record<DayTimelineBlock["state"], string> = {
  past: "text-muted-foreground/70",
  live: "text-foreground",
  next: "text-foreground",
  upcoming: "text-foreground/80",
};

function remainingLabel(count: number, isTomorrow: boolean): string {
  if (isTomorrow) {
    return count === 1 ? t("1 meeting") : t("{count} meetings", { count });
  }
  return count === 1
    ? t("1 meeting left")
    : t("{count} meetings left", { count });
}

interface DayTimelineProps {
  events: CalendarEvent[];
  now: Date;
  onOpenEvent?: (event: CalendarEvent) => void;
  className?: string;
  style?: CSSProperties;
}

/**
 * The shape of the day at a glance: an hour ruler with meetings placed on it,
 * a now marker, and how much of what's left is spent in calls.
 */
export function DayTimeline({
  events,
  now,
  onOpenEvent,
  className,
  style,
}: DayTimelineProps) {
  const { mode, layout } = useMemo(
    () => chooseDayTimeline(events, now),
    [events, now]
  );
  const isTomorrow = mode === "tomorrow";
  const lanesHeight =
    layout.laneCount * LANE_HEIGHT + (layout.laneCount - 1) * LANE_GAP;
  const trackHeight = NOW_LABEL_SPACE + lanesHeight;
  const dateLabel = (isTomorrow ? layout.start : now).toLocaleDateString(
    getIntlLocale(),
    {
      weekday: "short",
      day: "numeric",
      month: "short",
    }
  );

  const status = layout.live ? (
    <>
      <span
        className="size-1.5 shrink-0 rounded-full bg-recording"
        aria-hidden="true"
      />
      <span dir="auto" className="truncate">
        {layout.live.event.title
          ? t("In {title} until {time}", {
              title: layout.live.event.title,
              time: formatClock(layout.live.end),
            })
          : t("In a meeting until {time}", {
              time: formatClock(layout.live.end),
            })}
      </span>
    </>
  ) : layout.next && isTomorrow ? (
    <span className="truncate">
      {t("Starts at {time}", { time: formatClock(layout.next.start) })}
    </span>
  ) : layout.next ? (
    <span className="truncate">
      {t("Free until {time}", { time: formatClock(layout.next.start) })}
    </span>
  ) : layout.blocks.length > 0 ? (
    <span>{t("Nothing else scheduled")}</span>
  ) : null;

  const details = [
    layout.remainingCount > 0
      ? remainingLabel(layout.remainingCount, isTomorrow)
      : null,
    layout.remainingBusyMinutes > 0
      ? t("{duration} in calls", {
          duration: formatDuration(layout.remainingBusyMinutes),
        })
      : null,
    layout.laterCount > 0
      ? t("+{count} later", { count: layout.laterCount })
      : null,
  ].filter(Boolean);

  return (
    <section
      aria-label={isTomorrow ? t("Tomorrow") : t("Your day")}
      style={style}
      className={cn(
        "rounded-[18px] border border-border bg-card px-5 pb-4 pt-4",
        className
      )}
    >
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex items-baseline gap-3">
          <h2 className="text-eyebrow">
            {isTomorrow ? t("Tomorrow") : t("Your day")}
          </h2>
          <span className="text-xs text-muted-foreground">{dateLabel}</span>
        </div>
        <div className="flex min-w-0 items-center gap-3 text-xs text-muted-foreground">
          {status ? (
            <span className="flex min-w-0 items-center gap-1.5 font-medium text-foreground">
              {status}
            </span>
          ) : null}
          {details.map((detail) => (
            <span key={detail} className="flex shrink-0 items-center gap-3">
              <span aria-hidden="true" className="text-muted-foreground/50">
                ·
              </span>
              {detail}
            </span>
          ))}
        </div>
      </header>

      {/* Time runs left to right in every language. */}
      <div dir="ltr" className="relative mt-3" style={{ height: trackHeight }}>
        {/* Now marker */}
        {layout.nowInWindow ? (
          <div
            className="pointer-events-none absolute top-0 z-0 flex -translate-x-1/2 flex-col items-center"
            style={{ left: `${layout.nowLeft}%`, height: trackHeight + 12 }}
            aria-hidden="true"
          >
            <span className="font-mono text-micro leading-none tracking-tight text-foreground">
              {formatClock(now)}
            </span>
            <span className="mt-1.5 w-px flex-1 bg-foreground/55" />
            <span className="size-[7px] rounded-full border-[1.5px] border-card bg-foreground" />
          </div>
        ) : null}

        {layout.blocks.length === 0 ? (
          <p
            className="absolute inset-x-0 flex items-center justify-center text-[12.5px] text-muted-foreground"
            style={{ top: NOW_LABEL_SPACE, height: lanesHeight }}
          >
            {t("Nothing on the calendar. A good stretch for deep work.")}
          </p>
        ) : null}

        {layout.blocks.map((block) => {
          const title = block.event.title?.trim() || t("Untitled meeting");
          const range = `${formatClock(block.start)} – ${formatClock(block.end)}`;
          const room = Math.max(block.width, block.room);
          return (
            <button
              key={block.event.id}
              type="button"
              onClick={() => onOpenEvent?.(block.event)}
              title={`${title} · ${range}`}
              aria-label={`${title}, ${range}`}
              className="group absolute z-[1] flex flex-col justify-start gap-2 rounded-[6px] text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
              style={{
                left: `${block.left}%`,
                width: `calc(${room}% - 12px)`,
                top: NOW_LABEL_SPACE + block.lane * (LANE_HEIGHT + LANE_GAP),
                height: LANE_HEIGHT,
              }}
            >
              <span
                className={cn(
                  "block h-1.5 rounded-full transition-[filter] duration-[var(--motion-fast)] group-hover:brightness-125",
                  BAR_TONES[block.state],
                  block.state === "live" &&
                    "shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_22%,transparent)]"
                )}
                style={{
                  width: `max(6px, ${(block.width / room) * 100}%)`,
                }}
              />
              <span
                className={cn(
                  "flex min-w-0 items-baseline gap-1.5 text-[11.5px] leading-[15px] transition-colors duration-[var(--motion-fast)] group-hover:text-foreground",
                  LABEL_TONES[block.state],
                  (block.state === "next" || block.state === "live") &&
                    "font-medium"
                )}
              >
                {block.state === "live" ? (
                  <span
                    className="size-1.5 shrink-0 self-center rounded-full bg-recording"
                    aria-hidden="true"
                  />
                ) : null}
                <span className="shrink-0 font-mono text-[10.5px] font-normal tabular-nums text-muted-foreground">
                  {formatShortClock(block.start)}
                </span>
                <span dir="auto" className="truncate">
                  {title}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Hour ruler */}
      <div dir="ltr" className="relative mt-2 h-6" aria-hidden="true">
        <div className="absolute inset-x-0 top-0 h-px bg-border" />
        <div
          className="absolute left-0 top-0 h-px bg-foreground/10"
          style={{ width: layout.nowInWindow ? `${layout.nowLeft}%` : 0 }}
        />
        {layout.ticks.map((tick, index) => {
          const isFirst = index === 0;
          const isLast = index === layout.ticks.length - 1;
          return (
            <div
              key={tick.time.getTime()}
              className="absolute top-0"
              style={{ left: `${tick.left}%` }}
            >
              <span
                className={cn(
                  "absolute top-0 w-px bg-border",
                  tick.labeled || tick.newDay ? "h-[5px]" : "h-[3px]"
                )}
              />
              {tick.labeled || tick.newDay ? (
                <span
                  className={cn(
                    "absolute top-2 whitespace-nowrap font-mono text-micro leading-none",
                    tick.newDay ? "text-foreground" : "text-muted-foreground",
                    isFirst
                      ? "left-0"
                      : isLast
                        ? "right-0"
                        : "left-0 -translate-x-1/2"
                  )}
                >
                  {tick.newDay
                    ? tick.time.toLocaleDateString(getIntlLocale(), {
                        weekday: "short",
                      })
                    : formatHour(tick.time)}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
