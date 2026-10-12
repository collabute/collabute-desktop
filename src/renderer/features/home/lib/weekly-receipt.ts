import { getAppLanguage, getIntlLocale, t } from "@renderer/lib/i18n";
import type {
  MeetingListItem,
  MeetingStatus,
  MeetingTrailResponse,
  MeetingTrailStep,
  ScheduleRun,
} from "@shared/types";

/**
 * "Your week, given back": a Friday receipt built only from counts the app
 * already has. No estimates: every line is something that happened.
 */

const FRIDAY = 5;
/** A recording longer than this is a stuck timer, not a meeting. */
const MAX_MEETING_MINUTES = 8 * 60;
/** Meetings whose recording finished and was kept. */
const CAPTURED_STATUSES: ReadonlySet<MeetingStatus> = new Set([
  "PROCESSING",
  "TRANSCRIPT_READY",
  "COMPLETED",
]);
const FINISHED_RUN_STATUSES = new Set(["completed", "partial"]);

export const WEEKLY_RECEIPT_DISMISSED_KEY =
  "collabute.weeklyReceipt.dismissedWeek";
/** Set to "1" to show the receipt on any day (preview and QA). */
export const WEEKLY_RECEIPT_PREVIEW_KEY = "collabute.weeklyReceipt.preview";

/** Monday 00:00 local time of the week containing `now`. */
export function startOfWeek(now: Date): Date {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysSinceMonday = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - daysSinceMonday);
  return start;
}

/** Stable id for a week, used to remember a dismissal: Monday's date. */
export function weekKey(now: Date): string {
  const monday = startOfWeek(now);
  const month = String(monday.getMonth() + 1).padStart(2, "0");
  const day = String(monday.getDate()).padStart(2, "0");
  return `${monday.getFullYear()}-${month}-${day}`;
}

export function shouldShowWeeklyReceipt({
  now,
  dismissedWeek,
  preview = false,
}: {
  now: Date;
  dismissedWeek: string | null;
  preview?: boolean;
}): boolean {
  if (dismissedWeek === weekKey(now)) return false;
  return preview || now.getDay() === FRIDAY;
}

/** "Oct 5–9", or "Sep 29 – Oct 3" across a month boundary. */
export function formatWeekRange(now: Date): string {
  const start = startOfWeek(now);
  if (getAppLanguage() !== "en") {
    // Intl picks the locale's calendar and digits (Persian uses the solar calendar).
    return new Intl.DateTimeFormat(getIntlLocale(), {
      month: "short",
      day: "numeric",
    }).formatRange(start, now);
  }
  const month = (date: Date) =>
    date.toLocaleDateString(getIntlLocale(), { month: "short" });
  if (start.getMonth() === now.getMonth()) {
    return `${month(start)} ${start.getDate()}–${now.getDate()}`;
  }
  return `${month(start)} ${start.getDate()} – ${month(now)} ${now.getDate()}`;
}

/** "45 min", "2h", "4h 35m". */
export function formatMinutes(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  if (rounded < 60) return t("{count} min", { count: rounded });
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest === 0
    ? t("{count}h", { count: hours })
    : t("{hours}h {minutes}m", { hours, minutes: rest });
}

export type WeeklyReceiptLineId =
  | "meetings"
  | "decisions"
  | "tickets"
  | "followUps"
  | "pullRequests"
  | "routines";

export interface WeeklyReceiptLine {
  id: WeeklyReceiptLineId;
  label: string;
  count: number;
}

export interface WeeklyReceipt {
  weekKey: string;
  range: string;
  lines: WeeklyReceiptLine[];
  /** Minutes of meetings recorded this week. */
  recordedMinutes: number;
  /** False when there's nothing worth a receipt yet. */
  hasActivity: boolean;
}

export interface WeeklyReceiptInput {
  now: Date;
  meetings: readonly MeetingListItem[];
  /** Trails for this week's meetings; null where a trail couldn't load. */
  trails: ReadonlyArray<MeetingTrailResponse | null | undefined>;
  runs: readonly ScheduleRun[];
}

const parse = (value: string | null | undefined): number | null => {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
};

/** Recorded meetings that started this week, up to `now`. */
export function meetingsThisWeek(
  meetings: readonly MeetingListItem[],
  now: Date
): MeetingListItem[] {
  const from = startOfWeek(now).getTime();
  const to = now.getTime();
  return meetings.filter((meeting) => {
    const start = parse(meeting.actualStart);
    return (
      start !== null &&
      start >= from &&
      start <= to &&
      CAPTURED_STATUSES.has(meeting.status)
    );
  });
}

function recordedMinutes(meeting: MeetingListItem): number {
  const start = parse(meeting.actualStart);
  const end = parse(meeting.actualEnd);
  if (start === null || end === null || end <= start) return 0;
  return Math.min((end - start) / 60_000, MAX_MEETING_MINUTES);
}

function pluralize(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

export function buildWeeklyReceipt({
  now,
  meetings,
  trails,
  runs,
}: WeeklyReceiptInput): WeeklyReceipt {
  const captured = meetingsThisWeek(meetings, now);
  const minutes = captured.reduce(
    (total, meeting) => total + recordedMinutes(meeting),
    0
  );

  const decisionIds = new Set<string>();
  const ticketIds = new Set<string>();
  const followUps = new Set<string>();
  const mergedPullRequests = new Set<string>();

  for (const trail of trails) {
    if (!trail) continue;
    const steps: MeetingTrailStep[] = [...trail.meetingSteps];
    for (const thread of trail.threads) {
      if (thread.origin.kind === "decision") {
        decisionIds.add(`${trail.meetingId}:${thread.origin.sourceId}`);
      }
      steps.push(...thread.steps);
    }
    for (const step of steps) {
      if (step.type === "ticket") ticketIds.add(step.taskId);
      // A copied link isn't a follow-up; a message to someone is.
      if (step.type === "message" && step.channel !== "link") {
        followUps.add(
          `${trail.meetingId}:${step.channel}:${step.target}:${step.at}`
        );
      }
      if (step.type === "pull_request" && step.state === "merged") {
        mergedPullRequests.add(step.url);
      }
    }
  }

  const weekStart = startOfWeek(now).getTime();
  const routinesRun = runs.filter((run) => {
    if (!FINISHED_RUN_STATUSES.has(run.status)) return false;
    const finished = parse(run.completedAt) ?? parse(run.scheduledFor);
    return (
      finished !== null && finished >= weekStart && finished <= now.getTime()
    );
  }).length;

  const optional: WeeklyReceiptLine[] = [
    {
      id: "decisions",
      label: pluralize(
        decisionIds.size,
        t("Decision logged"),
        t("Decisions logged")
      ),
      count: decisionIds.size,
    },
    {
      id: "tickets",
      label: pluralize(
        ticketIds.size,
        t("Ticket created"),
        t("Tickets created")
      ),
      count: ticketIds.size,
    },
    {
      id: "followUps",
      label: pluralize(
        followUps.size,
        t("Follow-up sent"),
        t("Follow-ups sent")
      ),
      count: followUps.size,
    },
    {
      id: "pullRequests",
      label: pluralize(
        mergedPullRequests.size,
        t("Pull request merged"),
        t("Pull requests merged")
      ),
      count: mergedPullRequests.size,
    },
    {
      id: "routines",
      label: pluralize(routinesRun, t("Routine run"), t("Routines run")),
      count: routinesRun,
    },
  ];

  const lines: WeeklyReceiptLine[] = [
    {
      id: "meetings",
      label: pluralize(
        captured.length,
        t("Meeting captured"),
        t("Meetings captured")
      ),
      count: captured.length,
    },
    ...optional.filter((line) => line.count > 0),
  ];

  return {
    weekKey: weekKey(now),
    range: formatWeekRange(now),
    lines,
    recordedMinutes: Math.round(minutes),
    hasActivity: captured.length > 0 || routinesRun > 0,
  };
}
