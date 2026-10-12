import type { ScheduleSpec } from "@shared/types";
import { getIntlLocale, t } from "@renderer/lib/i18n";

/** Day index (0 = Sunday) for RRULE BYDAY codes. */
const RRULE_DAY_INDEX: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
};

/** Short weekday name ("Mon") for a day index (0 = Sunday) in the app language. */
function shortWeekday(index: number): string {
  // 2023-01-01 was a Sunday; noon UTC keeps the day stable in every timezone.
  const date = new Date(Date.UTC(2023, 0, 1 + index, 12));
  return new Intl.DateTimeFormat(getIntlLocale(), {
    weekday: "short",
    timeZone: "UTC",
  }).format(date);
}

function joinDays(days: string[]): string {
  return new Intl.ListFormat(getIntlLocale(), {
    style: "short",
    type: "unit",
  }).format(days);
}

function formatTimeInZone(iso: string, timezone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(getIntlLocale(), {
      timeZone: timezone,
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  } catch {
    return date.toLocaleString(getIntlLocale());
  }
}

function formatClock(hour: number, minute: number): string {
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  return new Intl.DateTimeFormat(getIntlLocale(), {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function formatRrule(rrule: string): string {
  const upper = rrule.toUpperCase();
  const freqMatch = /FREQ=(DAILY|WEEKLY)/.exec(upper);
  const byDayMatch = /BYDAY=([A-Z,]+)/.exec(upper);
  const byHourMatch = /BYHOUR=(\d+)/.exec(upper);
  const byMinuteMatch = /BYMINUTE=(\d+)/.exec(upper);
  const hour = byHourMatch ? Number.parseInt(byHourMatch[1], 10) : 9;
  const minute = byMinuteMatch ? Number.parseInt(byMinuteMatch[1], 10) : 0;
  const clock = formatClock(hour, minute);

  if (freqMatch?.[1] === "DAILY") {
    return t("Daily · {time}", { time: clock });
  }

  if (freqMatch?.[1] === "WEEKLY") {
    if (!byDayMatch) return t("Weekly · {time}", { time: clock });
    const days = joinDays(
      byDayMatch[1].split(",").map((d) => {
        const index = RRULE_DAY_INDEX[d];
        return index === undefined ? d : shortWeekday(index);
      })
    );
    return t("Every {days} · {time}", { days, time: clock });
  }

  return rrule;
}

function formatCron(expression: string): string {
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) return t("Cron · {expression}", { expression });

  const [minutePart, hourPart, , , dowPart] = parts;
  const minute = Number.parseInt(minutePart, 10);
  const hour = Number.parseInt(hourPart, 10);
  const hasClock = Number.isFinite(minute) && Number.isFinite(hour);
  const clock = hasClock ? formatClock(hour, minute) : null;

  if (dowPart === "*") {
    return clock
      ? t("Daily · {time}", { time: clock })
      : t("Cron · {expression}", { expression });
  }

  const days = joinDays(
    dowPart.split(",").map((d) => {
      if (!/^[0-7]$/.test(d)) return d;
      return shortWeekday(Number(d) % 7);
    })
  );
  return clock
    ? t("Every {days} · {time}", { days, time: clock })
    : t("Cron · {expression}", { expression });
}

export function formatScheduleSpec(
  spec: ScheduleSpec,
  timezone = "UTC"
): string {
  if (spec.type === "once") {
    return t("Once · {date}", { date: formatTimeInZone(spec.runAt, timezone) });
  }
  if (spec.type === "cron") {
    return formatCron(spec.expression);
  }
  return formatRrule(spec.rrule);
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";

  const diffMs = date.getTime() - Date.now();
  const abs = Math.abs(diffMs);
  const minutes = Math.round(abs / 60_000);
  const hours = Math.round(abs / 3_600_000);
  const days = Math.round(abs / 86_400_000);
  const future = diffMs >= 0;

  if (minutes < 1) return future ? t("now") : t("just now");
  if (minutes < 60) {
    return future
      ? t("in {count}m", { count: minutes })
      : t("{count}m ago", { count: minutes });
  }
  if (hours < 48) {
    return future
      ? t("in {count}h", { count: hours })
      : t("{count}h ago", { count: hours });
  }
  return future
    ? t("in {count}d", { count: days })
    : t("{count}d ago", { count: days });
}

export function formatAbsoluteTime(
  iso: string | null | undefined,
  timezone = "UTC"
): string {
  if (!iso) return "—";
  return formatTimeInZone(iso, timezone);
}
