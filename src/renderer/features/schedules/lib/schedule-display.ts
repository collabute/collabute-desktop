import type {
  Schedule,
  ScheduleKind,
  ScheduleRun,
  ScheduleSpec,
  ScheduleStatus,
} from "@shared/types";

export function formatScheduleSpec(
  spec: ScheduleSpec | unknown,
  timezone?: string
): string {
  if (!spec || typeof spec !== "object") return "Unknown cadence";
  const s = spec as ScheduleSpec;
  if (s.type === "once") {
    return `Once · ${formatShortDateTime(s.runAt, timezone)}`;
  }
  if (s.type === "cron") {
    return humanizeCron(s.expression);
  }
  if (s.type === "rrule") {
    return "Custom recurrence";
  }
  return "Unknown cadence";
}

const CRON_DOW_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export function humanizeCron(expression: string): string {
  const parts = expression.trim().split(/\s+/);
  const fields = parts.length === 6 ? parts.slice(1) : parts;
  if (fields.length < 5) return expression;

  const [minute, hour, dayOfMonth, month, dayOfWeek] = fields;
  if (!minute || !hour || !dayOfMonth || !month || !dayOfWeek) {
    return expression;
  }
  if (month !== "*") return expression;

  const time = formatCronTime(minute, hour);
  if (!time) return expression;

  if (dayOfMonth === "*" && (dayOfWeek === "*" || dayOfWeek === "?")) {
    return `Every day at ${time}`;
  }

  if (dayOfMonth === "*" && isWeekdayRange(dayOfWeek)) {
    return `Every weekday at ${time}`;
  }

  if (dayOfMonth === "*" && dayOfWeek !== "*") {
    const days = formatCronDays(dayOfWeek);
    if (days) return `${days} at ${time}`;
  }

  if (dayOfWeek === "*" && dayOfMonth === "1") {
    return `On the 1st of each month at ${time}`;
  }

  if (dayOfWeek === "*" && /^\d+$/.test(dayOfMonth)) {
    return `On day ${dayOfMonth} of each month at ${time}`;
  }

  return expression;
}

function formatCronTime(minute: string, hour: string): string | null {
  if (!/^\d+$/.test(minute) || !/^\d+$/.test(hour)) return null;
  const hourNum = Number(hour);
  const minuteNum = Number(minute);
  if (hourNum > 23 || minuteNum > 59) return null;

  const date = new Date();
  date.setHours(hourNum, minuteNum, 0, 0);
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function isWeekdayRange(dayOfWeek: string): boolean {
  const normalized = dayOfWeek.toUpperCase();
  return normalized === "1-5" || normalized === "MON-FRI";
}

function formatCronDays(dayOfWeek: string): string | null {
  const normalized = dayOfWeek.toUpperCase().replace(/7/g, "0");
  const tokens = normalized.split(",").flatMap((token) => {
    if (token === "0-6" || token === "*") return [];
    if (token.includes("-")) {
      const [startRaw, endRaw] = token.split("-");
      const start = cronDayIndex(startRaw ?? "");
      const end = cronDayIndex(endRaw ?? "");
      if (start === null || end === null || end < start) return [];
      return Array.from({ length: end - start + 1 }, (_, index) => start + index);
    }
    const index = cronDayIndex(token);
    return index === null ? [] : [index];
  });

  const unique = [...new Set(tokens)].sort((a, b) => a - b);
  if (unique.length === 0) return null;

  const names = unique.map((index) => CRON_DOW_NAMES[index]);
  if (names.length === 1) return `Every ${names[0]}`;
  if (names.length === 2) return `Every ${names[0]} and ${names[1]}`;
  return `Every ${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

function cronDayIndex(token: string): number | null {
  const named: Record<string, number> = {
    SUN: 0,
    MON: 1,
    TUE: 2,
    WED: 3,
    THU: 4,
    FRI: 5,
    SAT: 6,
  };
  if (token in named) return named[token];
  if (!/^\d+$/.test(token)) return null;
  const value = Number(token);
  if (value === 7) return 0;
  if (value < 0 || value > 6) return null;
  return value;
}

export function formatShortDateTime(
  iso: string | null | undefined,
  timezone?: string
): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: timezone || undefined,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const diffMs = Date.now() - new Date(iso).getTime();
  const abs = Math.abs(diffMs);
  const minutes = Math.floor(abs / 60_000);
  const hours = Math.floor(abs / 3_600_000);
  const days = Math.floor(abs / 86_400_000);

  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return formatShortDateTime(iso);
}

const PENDING_RUN_STALE_MS = 20 * 60 * 1000;
const RUNNING_RUN_STALE_MS = 2 * 60 * 60 * 1000;

export function isScheduleRunInFlight(
  run: Pick<
    ScheduleRun,
    "status" | "startedAt" | "completedAt" | "updatedAt" | "createdAt"
  > | null | undefined,
  now = Date.now()
): boolean {
  if (!run || run.completedAt) return false;
  if (run.status !== "pending" && run.status !== "running") return false;

  const stamp = run.startedAt ?? run.updatedAt ?? run.createdAt;
  const ts = Date.parse(stamp);
  if (Number.isNaN(ts)) return false;

  const maxAgeMs =
    run.status === "running" ? RUNNING_RUN_STALE_MS : PENDING_RUN_STALE_MS;
  return now - ts < maxAgeMs;
}

export function formatNextRunLabel(
  schedule: Pick<Schedule, "nextRunAt" | "timezone" | "status">
): string {
  if (schedule.status === "paused") return "Paused";
  if (schedule.status === "completed") return "Completed";
  if (!schedule.nextRunAt) return "No upcoming run";
  const next = new Date(schedule.nextRunAt).getTime();
  const diffMs = next - Date.now();
  if (diffMs < 0) return "Due soon";
  const hours = Math.floor(diffMs / 3_600_000);
  const days = Math.floor(diffMs / 86_400_000);
  if (days >= 1) return `Next run in ${days}d`;
  if (hours >= 1) return `Next run in ${hours}h`;
  return `Next run ${formatShortDateTime(schedule.nextRunAt, schedule.timezone)}`;
}

export function getScheduleStatusLabel(status: ScheduleStatus | string): string {
  switch (status) {
    case "active":
      return "Active";
    case "paused":
      return "Paused";
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    default:
      return status;
  }
}

export function getScheduleStatusToneClass(
  status: ScheduleStatus | string
): string {
  switch (status) {
    case "active":
      return "bg-emerald-500/10 text-emerald-400 border-emerald-500/30";
    case "paused":
      return "bg-amber-500/10 text-amber-400 border-amber-500/30";
    case "completed":
      return "bg-sky-500/10 text-sky-400 border-sky-500/30";
    case "failed":
      return "bg-red-500/10 text-red-400 border-red-500/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export function getScheduleKindLabel(kind: ScheduleKind | string): string {
  return kind === "RECURRING" ? "Recurring" : "One-shot";
}

export function getRunStatusToneClass(status: string): string {
  switch (status) {
    case "completed":
    case "success":
      return "text-emerald-400";
    case "failed":
    case "error":
      return "text-red-400";
    case "running":
    case "in_progress":
      return "text-sky-400";
    default:
      return "text-muted-foreground";
  }
}

export function extractRunReport(output: unknown): string | null {
  if (typeof output === "string") return output;
  if (output && typeof output === "object") {
    const record = output as Record<string, unknown>;
    if (typeof record.report === "string") return record.report;
    if (typeof record.summary === "string") return record.summary;
    if (typeof record.message === "string") return record.message;
    if (typeof record.brief === "string") return record.brief;
  }
  return null;
}

export function extractRunReportPreview(output: unknown): string | null {
  const report = extractRunReport(output);
  return report ? report.slice(0, 280) : null;
}

export function formatTrustMode(mode: string | undefined | null): string {
  switch (mode) {
    case "ask_first":
      return "I'll ask first";
    case "confirm_preview":
      return "I'll draft, you approve";
    case "auto_execute":
      return "Runs automatically";
    default:
      return "I'll draft, you approve";
  }
}

export function formatScheduleSource(
  source: Schedule["source"],
  sourceMeetingId: string | null
): string {
  if (source === "meeting") {
    return sourceMeetingId ? "From meeting" : "From meeting";
  }
  if (source === "chat") return "From chat";
  if (source === "manual") return "Manual";
  return "Unknown";
}

export function formatScheduleDelivery(delivery: unknown): string {
  const flags =
    delivery && typeof delivery === "object"
      ? (delivery as {
          inbox?: boolean;
          email?: boolean;
          slack?: boolean;
          imessage?: boolean;
        })
      : { inbox: true };

  const channels: string[] = [];
  if (flags.inbox !== false) channels.push("Inbox");
  if (flags.imessage === true) channels.push("iMessage");
  if (flags.email === true) channels.push("Email");
  if (flags.slack === true) channels.push("Slack");

  return channels.length > 0 ? channels.join(" · ") : "Inbox";
}
