import type { ScheduleSpec } from "@shared/types";

const WEEKDAY_LABELS: Record<string, string> = {
  SU: "Sun",
  MO: "Mon",
  TU: "Tue",
  WE: "Wed",
  TH: "Thu",
  FR: "Fri",
  SA: "Sat",
};

function formatTimeInZone(iso: string, timezone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: timezone,
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

function formatClock(hour: number, minute: number): string {
  const h = ((hour + 11) % 12) + 1;
  const suffix = hour >= 12 ? "PM" : "AM";
  return `${h}:${String(minute).padStart(2, "0")} ${suffix}`;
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
    return `Daily · ${clock}`;
  }

  if (freqMatch?.[1] === "WEEKLY") {
    const days = byDayMatch
      ? byDayMatch[1]
          .split(",")
          .map((d) => WEEKDAY_LABELS[d] ?? d)
          .join(", ")
      : "week";
    return `Every ${days} · ${clock}`;
  }

  return rrule;
}

function formatCron(expression: string): string {
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) return `Cron · ${expression}`;

  const [minutePart, hourPart, , , dowPart] = parts;
  const minute = Number.parseInt(minutePart, 10);
  const hour = Number.parseInt(hourPart, 10);
  const hasClock = Number.isFinite(minute) && Number.isFinite(hour);
  const clock = hasClock ? formatClock(hour, minute) : null;

  if (dowPart === "*") {
    return clock ? `Daily · ${clock}` : `Cron · ${expression}`;
  }

  const dayMap: Record<string, string> = {
    "0": "Sun",
    "1": "Mon",
    "2": "Tue",
    "3": "Wed",
    "4": "Thu",
    "5": "Fri",
    "6": "Sat",
    "7": "Sun",
  };
  const days = dowPart
    .split(",")
    .map((d) => dayMap[d] ?? d)
    .join(", ");
  return clock ? `Every ${days} · ${clock}` : `Cron · ${expression}`;
}

export function formatScheduleSpec(
  spec: ScheduleSpec,
  timezone = "UTC"
): string {
  if (spec.type === "once") {
    return `Once · ${formatTimeInZone(spec.runAt, timezone)}`;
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

  const suffix = diffMs >= 0 ? "" : " ago";
  const prefix = diffMs >= 0 ? "in " : "";

  if (minutes < 1) return diffMs >= 0 ? "now" : "just now";
  if (minutes < 60) return `${prefix}${minutes}m${suffix}`;
  if (hours < 48) return `${prefix}${hours}h${suffix}`;
  return `${prefix}${days}d${suffix}`;
}

export function formatAbsoluteTime(
  iso: string | null | undefined,
  timezone = "UTC"
): string {
  if (!iso) return "—";
  return formatTimeInZone(iso, timezone);
}
