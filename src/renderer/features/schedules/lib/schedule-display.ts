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

/** "Run now" should start within seconds; scheduled runs get slack for worker lag. */
const MANUAL_PENDING_STALE_MS = 2 * 60 * 1000;
const SCHEDULED_PENDING_STALE_MS = 20 * 60 * 1000;
const RUNNING_RUN_STALE_MS = 2 * 60 * 60 * 1000;
const MANUAL_RUN_TOLERANCE_MS = 60 * 1000;

export type RunLifecycle = Pick<
  ScheduleRun,
  "status" | "startedAt" | "completedAt" | "updatedAt" | "createdAt" | "scheduledFor"
>;

export function isFailedRunStatus(status: string): boolean {
  return status === "failed" || status === "error";
}

export function isCompletedRunStatus(status: string): boolean {
  return status === "completed" || status === "success";
}

export function isActiveRunStatus(status: string): boolean {
  return status === "pending" || status === "running" || status === "in_progress";
}

/** A "Run now" run is scheduled for the moment it was created. */
export function isManualRun(
  run: Pick<ScheduleRun, "scheduledFor" | "createdAt">
): boolean {
  const gap = Math.abs(Date.parse(run.scheduledFor) - Date.parse(run.createdAt));
  return !Number.isNaN(gap) && gap < MANUAL_RUN_TOLERANCE_MS;
}

export function isScheduleRunInFlight(
  run: RunLifecycle | null | undefined,
  now = Date.now()
): boolean {
  if (!run || run.completedAt) return false;
  if (!isActiveRunStatus(run.status)) return false;

  const stamp = run.startedAt ?? run.updatedAt ?? run.createdAt;
  const ts = Date.parse(stamp);
  if (Number.isNaN(ts)) return false;

  const maxAgeMs =
    run.status === "pending"
      ? isManualRun(run)
        ? MANUAL_PENDING_STALE_MS
        : SCHEDULED_PENDING_STALE_MS
      : RUNNING_RUN_STALE_MS;
  return now - ts < maxAgeMs;
}

/** Active run that exceeded the in-flight window without finishing. */
export function isScheduleRunStale(
  run: RunLifecycle | null | undefined,
  now = Date.now()
): boolean {
  if (!run || run.completedAt) return false;
  if (!isActiveRunStatus(run.status)) return false;
  return !isScheduleRunInFlight(run, now);
}

/**
 * "Completed" (not "Delivered"): the run only tells us the brief was produced.
 * Delivery receipts are not part of the run record.
 */
export function getRunStatusLabel(status: string, stale = false): string {
  if (isCompletedRunStatus(status)) return "Completed";
  if (isFailedRunStatus(status)) return "Failed";
  switch (status) {
    case "pending":
      return stale ? "Not started" : "Queued";
    case "running":
    case "in_progress":
      return stale ? "Taking longer than usual" : "Running";
    case "partial":
      return "Partially completed";
    default:
      return status;
  }
}

/** The moment a run's row should be dated by. */
export function getRunTimestampIso(run: RunLifecycle): string {
  return run.completedAt ?? run.startedAt ?? run.createdAt;
}

export function getDeliveryChannels(delivery: unknown): string[] {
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
  return channels.length > 0 ? channels : ["Inbox"];
}

/** Header timing line. Pause state is carried by the badge, never repeated here. */
export function formatScheduleTiming(
  schedule: Pick<
    Schedule,
    "scheduleSpec" | "timezone" | "nextRunAt" | "lastRunAt" | "status"
  >
): string {
  const spec = schedule.scheduleSpec;
  if (spec.type === "once") {
    const finished = schedule.status === "completed" || !schedule.nextRunAt;
    if (finished && schedule.lastRunAt) {
      return `Ran ${formatShortDateTime(schedule.lastRunAt, schedule.timezone)}`;
    }
    return `Runs once · ${formatShortDateTime(spec.runAt, schedule.timezone)}`;
  }
  const cadence = formatScheduleSpec(spec, schedule.timezone);
  if (!schedule.nextRunAt || schedule.status !== "active") return cadence;
  return `${cadence} · Next ${formatShortDateTime(schedule.nextRunAt, schedule.timezone)}`;
}

/** Schedule status folded together with last-run health for the header badge. */
export type ScheduleHealth = ScheduleStatus | "attention";

export function getScheduleHealth(
  schedule: Pick<Schedule, "status">,
  latestRun: RunLifecycle | null | undefined,
  now = Date.now()
): ScheduleHealth {
  if (schedule.status !== "active" || !latestRun) return schedule.status;
  if (isFailedRunStatus(latestRun.status)) return "attention";
  if (isScheduleRunStale(latestRun, now)) return "attention";
  return "active";
}

/** What the status card should say; null when the latest run completed and the brief speaks for itself. */
export type RoutineStatusKind =
  | "queuing"
  | "preparing"
  | "stuck"
  | "failed"
  | "empty";

export function getRoutineStatus(
  latestRun: RunLifecycle | null | undefined,
  runNowPending: boolean,
  now = Date.now()
): RoutineStatusKind | null {
  if (runNowPending) return "queuing";
  if (!latestRun) return "empty";
  if (isActiveRunStatus(latestRun.status)) {
    return isScheduleRunInFlight(latestRun, now) ? "preparing" : "stuck";
  }
  if (isFailedRunStatus(latestRun.status)) return "failed";
  return null;
}

export function formatHistoryGroupLabel(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (sameDay(date, now)) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return "Yesterday";
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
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

export function getScheduleStatusLabel(status: ScheduleHealth | string): string {
  switch (status) {
    case "active":
      return "Active";
    case "paused":
      return "Paused";
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    case "attention":
      return "Needs attention";
    default:
      return status;
  }
}

/** Being on is the default state, so "active" stays neutral; colour is reserved for problems. */
export function getScheduleStatusToneClass(status: ScheduleHealth | string): string {
  switch (status) {
    case "attention":
      return "border-warning/30 bg-warning/10 text-warning";
    case "failed":
      return "border-destructive/25 bg-destructive/10 text-destructive";
    case "paused":
      return "border-border bg-muted/40 text-muted-foreground";
    default:
      return "border-border text-muted-foreground";
  }
}

export function getScheduleKindLabel(kind: ScheduleKind | string): string {
  return kind === "RECURRING" ? "Recurring" : "One-shot";
}

export function getRunStatusToneClass(status: string, stale = false): string {
  if (stale) return "text-warning";
  if (isCompletedRunStatus(status)) return "text-success";
  if (isFailedRunStatus(status)) return "text-destructive";
  return "text-muted-foreground";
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

const RUN_REPORT_PREVIEW_LIMIT = 280;

/** Plain-text excerpt for list rows. Briefs are markdown; the row is a two-line clamp. */
export function extractRunReportPreview(output: unknown): string | null {
  const report = extractRunReport(output);
  if (!report) return null;
  const plain = markdownToPlainPreview(report);
  if (!plain) return null;
  return truncatePreview(plain, RUN_REPORT_PREVIEW_LIMIT);
}

function markdownToPlainPreview(markdown: string): string {
  const withoutFences = markdown
    .replace(/\r\n/g, "\n")
    .replace(/```[^\n]*\n([\s\S]*?)```/g, "$1");
  const parts: string[] = [];

  for (const rawLine of withoutFences.split("\n")) {
    const plain = plainMarkdownLine(rawLine);
    if (plain) parts.push(plain);
  }

  return joinPreviewParts(parts);
}

function plainMarkdownLine(rawLine: string): string {
  let line = rawLine.trim();
  if (!line || isMarkdownRule(line)) return "";

  line = line.replace(/^#{1,6}\s+/, "");
  line = line.replace(/^>\s?/, "");
  line = line.replace(/^[-*+]\s+/, "");
  if (line.includes("|")) {
    line = line.replace(/^\|/, "").replace(/\|$/, "").replace(/\s*\|\s*/g, " ");
  }

  return stripInlineMarkdown(line);
}

function isMarkdownRule(line: string): boolean {
  return (
    /^([-*_])\1{2,}$/.test(line) ||
    /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line)
  );
}

function stripInlineMarkdown(value: string): string {
  return value
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/(\*\*\*|___)(.+?)\1/g, "$2")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^\w*])\*([^*\n]+)\*(?!\w)/g, "$1$2")
    .replace(/~~(.+?)~~/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function joinPreviewParts(parts: string[]): string {
  return parts
    .map((part, index) => {
      if (index === parts.length - 1) return part;
      return /[.!?…:]$/.test(part) ? part : `${part}.`;
    })
    .join(" ");
}

function truncatePreview(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > limit - 40 ? cut.slice(0, lastSpace) : cut).trimEnd();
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
  return getDeliveryChannels(delivery).join(" · ");
}
