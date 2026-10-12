import type {
  CreateScheduleRequest,
  Schedule,
  ScheduleContext,
  ScheduleKind,
  ScheduleSpec,
  ScheduleTrustMode,
} from "@shared/types";
import { t } from "@renderer/lib/i18n";
import { formatScheduleSpec } from "./schedule-display";

export type RoutineCategory = "meetings" | "rhythm" | "personal";
export type RoutineSource = "meetings" | "tasks" | "calendar";
export type RoutineScope = "meeting" | "week";
export type RoutineMoment = "before" | "after" | "week";

export interface RoutineDefinition {
  id: string;
  slash: string;
  name: string;
  description: string;
  job: string;
  category: RoutineCategory;
  sources: RoutineSource[];
  scope: RoutineScope;
  moment: RoutineMoment;
  featured?: boolean;
  sampleBrief: string;
  kind: ScheduleKind;
  trustMode: ScheduleTrustMode;
  prompt: string;
  buildSpec: (now?: Date) => ScheduleSpec;
}

export const ROUTINE_CATEGORY_LABEL: Record<RoutineCategory, string> = {
  meetings: t("From meetings"),
  rhythm: t("Weekly rhythm"),
  personal: t("Personal"),
};

export const ROUTINE_SOURCE_LABEL: Record<RoutineSource, string> = {
  meetings: t("Meetings"),
  tasks: t("Tasks"),
  calendar: t("Calendar"),
};

export const ROUTINE_SCOPE_LABEL: Record<RoutineScope, string> = {
  meeting: t("This meeting"),
  week: t("This week"),
};

export const ROUTINE_MOMENT_LABEL: Record<RoutineMoment, string> = {
  before: t("Before a meeting"),
  after: t("After a meeting"),
  week: t("The week"),
};

export const ROUTINE_MOMENT_ORDER: readonly RoutineMoment[] = [
  "before",
  "after",
  "week",
];

export const CUSTOM_ROUTINE_PROMPT =
  "Help me create a new routine. Ask what I want automated, how often it should run, and where to deliver the results. Then prepare a schedule I can confirm.";

const DEFAULT_TRUST: ScheduleTrustMode = "confirm_preview";

export const ROUTINES: readonly RoutineDefinition[] = [
  {
    id: "pre-meeting-brief",
    slash: "pre-meeting",
    name: t("Pre-meeting brief"),
    description: t(
      "Morning of: last notes, attendees, and open tasks with those people."
    ),
    job: t("Walk in knowing what was left open"),
    category: "meetings",
    sources: ["meetings", "calendar", "tasks"],
    scope: "meeting",
    moment: "before",
    featured: true,
    kind: "RECURRING",
    trustMode: DEFAULT_TRUST,
    buildSpec: () => ({ type: "cron", expression: "0 8 * * 1-5" }),
    sampleBrief: [
      t("Today · Design sync 10:00"),
      t("Last time: ship the empty state, defer billing."),
      t("Open with Maya: onboarding copy."),
      t("Ask: is the Friday demo still on?"),
    ].join("\n"),
    prompt: `You are preparing a pre-meeting brief for meetings on my calendar today.

For each meeting happening today:
- Title, time, and attendees
- What was decided or left open the last time I met these people (from meeting notes)
- Open tasks involving those attendees
- 2–3 questions I should walk in with

Skip cancelled or all-day noise. Be specific. If I have no meetings today, say so and stop.
Do not create tasks, events, or routines unless I ask.`,
  },
  {
    id: "one-on-one-prep",
    slash: "one-on-one",
    name: t("1:1 prep"),
    description: t(
      "Prep for upcoming 1:1s from the last conversation and open work."
    ),
    job: t("Walk into 1:1s with last time and open work"),
    category: "meetings",
    sources: ["meetings", "calendar", "tasks"],
    scope: "meeting",
    moment: "before",
    kind: "RECURRING",
    trustMode: DEFAULT_TRUST,
    buildSpec: () => ({ type: "cron", expression: "0 8 * * 1-5" }),
    sampleBrief: [
      t("1:1 with Alex · 2:00"),
      t("Last week: career chat, stalled hiring doc."),
      t("Follow up: intro to Priya."),
      t("Suggested: 20 min hiring, 10 min growth."),
    ].join("\n"),
    prompt: `You are preparing 1:1 briefs for my upcoming one-on-one meetings (next 2 business days).

For each 1:1:
- Who it's with and when
- What we covered last time
- Open tasks, commitments, or follow-ups involving them
- A suggested agenda (3 bullets)

If I have no 1:1s coming up, say so. Do not create tasks or routines unless I ask.`,
  },
  {
    id: "weekly-digest",
    slash: "weekly-digest",
    name: t("Weekly meeting digest"),
    description: t(
      "Friday: decisions, open questions, and stale commitments from the week."
    ),
    job: t("Friday: decisions, open questions, stale commitments"),
    category: "meetings",
    sources: ["meetings", "tasks"],
    scope: "week",
    moment: "week",
    kind: "RECURRING",
    trustMode: DEFAULT_TRUST,
    buildSpec: () => ({ type: "cron", expression: "0 16 * * 5" }),
    sampleBrief: [
      t("This week"),
      t("Decided: pause the Q3 launch copy."),
      t("Still open: pricing owner."),
      t("Stale: Sam still owes the customer list from Tuesday."),
    ].join("\n"),
    prompt: `Write a Friday digest of my meetings this week.

Sections:
- Decisions
- Open questions
- Commitments that are still not done
- Anything I should carry into next week

Use meeting notes and tasks. Be concrete (who, what, when). Do not create tasks or routines unless I ask.`,
  },
  {
    id: "follow-up-reminder",
    slash: "follow-up",
    name: t("Follow-up reminder"),
    description: t(
      "A one-shot nudge to follow up on something from a meeting or chat."
    ),
    job: t("Draft the follow-up before you forget"),
    category: "meetings",
    sources: ["meetings", "tasks"],
    scope: "meeting",
    moment: "after",
    featured: true,
    kind: "ONE_SHOT",
    trustMode: DEFAULT_TRUST,
    buildSpec: (now = new Date()) => ({
      type: "once",
      runAt: buildFollowUpRunAt(now),
    }),
    sampleBrief: [
      t("Follow up with Priya on pricing."),
      t("From Tuesday’s call: she was checking legal."),
      t("Draft: short note asking if there’s an update."),
    ].join("\n"),
    prompt: `This is a follow-up reminder.

Look at my recent meetings and tasks. Remind me what I said I would follow up on, with whom, and why it matters. If a specific follow-up was mentioned when this routine was created, use that.

Keep it short. Include a suggested message I could send. Do not send anything or create a routine unless I ask.`,
  },
  {
    id: "monday-team-brief",
    slash: "monday-brief",
    name: t("Monday team brief"),
    description: t("Open tasks, blockers, and this week’s meetings."),
    job: t("Start the week knowing what’s at risk"),
    category: "rhythm",
    sources: ["tasks", "calendar", "meetings"],
    scope: "week",
    moment: "week",
    featured: true,
    kind: "RECURRING",
    trustMode: DEFAULT_TRUST,
    buildSpec: () => ({ type: "cron", expression: "0 9 * * 1" }),
    sampleBrief: [
      t("This week"),
      t("Meetings: Design sync Mon, customer call Wed."),
      t("Open: onboarding empty state, billing copy."),
      t("Blocked: waiting on legal for pricing."),
    ].join("\n"),
    prompt: `Write my Monday team brief.

Cover:
- This week’s meetings
- Open tasks and blockers
- What looks at risk

Use my tasks, calendar, and recent meetings. Keep it scannable. Do not create tasks or routines unless I ask.`,
  },
  {
    id: "friday-wrap",
    slash: "friday-wrap",
    name: t("Friday wrap"),
    description: t(
      "What moved this week, what’s stuck, and what next week needs."
    ),
    job: t("Close the week: what moved, what’s stuck"),
    category: "rhythm",
    sources: ["tasks", "meetings"],
    scope: "week",
    moment: "week",
    kind: "RECURRING",
    trustMode: DEFAULT_TRUST,
    buildSpec: () => ({ type: "cron", expression: "0 16 * * 5" }),
    sampleBrief: [
      t("Moved: empty state shipped."),
      t("Stuck: billing copy, still no owner."),
      t("Next week: customer call Wednesday — prep Tuesday."),
    ].join("\n"),
    prompt: `Write a Friday wrap.

Sections:
- What moved
- What’s stuck
- What next week needs from me

Use tasks and meetings from this week. Be honest and specific. Do not create tasks or routines unless I ask.`,
  },
  {
    id: "stale-commitments",
    slash: "stale",
    name: t("Stale commitments"),
    description: t("Meeting promises that still aren’t done."),
    job: t("Meeting promises that still aren’t done"),
    category: "rhythm",
    sources: ["meetings", "tasks"],
    scope: "week",
    moment: "week",
    kind: "RECURRING",
    trustMode: DEFAULT_TRUST,
    buildSpec: () => ({ type: "cron", expression: "0 10 * * 1" }),
    sampleBrief: [
      t("From last Tuesday: Sam — send customer list."),
      t("From 1:1: you — share the hiring doc."),
      t("Both older than 5 days."),
    ].join("\n"),
    prompt: `Find stale commitments from my meetings: things I or others promised that are still not done.

List each with who, what, which meeting, and how old it is. Flag anything older than a week. Do not create tasks or routines unless I ask.`,
  },
  {
    id: "tomorrows-rundown",
    slash: "tomorrow",
    name: t("Tomorrow’s rundown"),
    description: t("Evening: tomorrow’s meetings and due tasks."),
    job: t("Tonight: tomorrow’s meetings and due work"),
    category: "personal",
    sources: ["calendar", "tasks", "meetings"],
    scope: "week",
    moment: "week",
    kind: "RECURRING",
    trustMode: DEFAULT_TRUST,
    buildSpec: () => ({ type: "cron", expression: "0 18 * * 1-5" }),
    sampleBrief: [
      t("Tomorrow"),
      t("10:00 Design sync — last notes attached."),
      t("Due: hiring doc comment."),
      t("Prep: 15 min before the 10:00."),
    ].join("\n"),
    prompt: `Write tonight’s rundown for tomorrow.

Include:
- Tomorrow’s meetings, with one line of context from prior notes if I have them
- Tasks due tomorrow
- Anything I should prep tonight

If tomorrow is light, say so. Do not create tasks or routines unless I ask.`,
  },
  {
    id: "waiting-on",
    slash: "waiting-on",
    name: t("Waiting on"),
    description: t("Twice a week: things you asked others for."),
    job: t("What you asked others for, and since when"),
    category: "personal",
    sources: ["meetings", "tasks"],
    scope: "week",
    moment: "week",
    kind: "RECURRING",
    trustMode: DEFAULT_TRUST,
    buildSpec: () => ({ type: "cron", expression: "0 10 * * 2,4" }),
    sampleBrief: [
      t("Priya — pricing from legal (Tue)."),
      t("Alex — hiring doc (last 1:1)."),
      t("Nothing from me blocking them."),
    ].join("\n"),
    prompt: `List what I am waiting on from other people.

Use meetings and tasks. For each item: who, what, since when, and whether I owe them anything first. Do not nudge anyone or create tasks unless I ask.`,
  },
];

export function getRoutineById(id: string): RoutineDefinition | undefined {
  return ROUTINES.find((routine) => routine.id === id);
}

export function getRoutineBySlash(
  slash: string
): RoutineDefinition | undefined {
  const normalized = slash.trim().toLowerCase();
  return ROUTINES.find((routine) => routine.slash === normalized);
}

export function getLocalTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export function buildFollowUpRunAt(now = new Date()): string {
  const run = new Date(now);
  run.setDate(run.getDate() + 3);
  run.setHours(10, 0, 0, 0);
  if (run.getTime() <= now.getTime()) {
    run.setDate(run.getDate() + 1);
  }
  return run.toISOString();
}

export function getFeaturedRoutines(): RoutineDefinition[] {
  return ROUTINES.filter((routine) => routine.featured);
}

export function getRoutinesByMoment(
  moment: RoutineMoment,
  options?: { excludeFeatured?: boolean }
): RoutineDefinition[] {
  return ROUTINES.filter((routine) => {
    if (routine.moment !== moment) return false;
    if (options?.excludeFeatured && routine.featured) return false;
    return true;
  });
}

export function commandContextForRoutine(
  routine: RoutineDefinition
): Array<"home" | "meeting" | "both"> {
  return routine.scope === "week" ? ["home"] : ["both"];
}

export function buildTryNowPrompt(
  routine: RoutineDefinition,
  options?: { meetingTitle?: string; meetingId?: string }
): string {
  const focus = options?.meetingTitle
    ? `Focus on this meeting: ${options.meetingTitle}.`
    : options?.meetingId
      ? "Focus on the meeting I have open."
      : null;
  const meetingIdLine = options?.meetingId
    ? `Meeting ID: ${options.meetingId}.`
    : null;

  return [
    routine.prompt,
    focus,
    meetingIdLine,
    "",
    "Run this once now. Use whatever meetings, tasks, and calendar data you can access.",
    "If an integration is missing, still write the full answer from available data and mention the gap.",
    "Do not create a schedule or routine.",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

export function buildSubscribeChatPrompt(routine: RoutineDefinition): string {
  const spec = routine.buildSpec();
  const cadence = formatScheduleSpec(spec, getLocalTimezone());
  return [
    `Create a ${routine.kind === "RECURRING" ? "recurring" : "one-shot"} routine named "${routine.name}".`,
    `Cadence: ${cadence}.`,
    "Trust: I'll draft, you approve. Deliver to inbox.",
    "",
    "Prompt:",
    routine.prompt,
  ].join("\n");
}

export function buildCreateScheduleRequest(
  routine: RoutineDefinition,
  timezone = getLocalTimezone()
): CreateScheduleRequest {
  return {
    kind: routine.kind,
    name: routine.name,
    prompt: routine.prompt,
    timezone,
    scheduleSpec: routine.buildSpec(),
    trustMode: routine.trustMode,
    delivery: { inbox: true },
    source: "manual",
    context: { routineId: routine.id },
  };
}

/** Routines saved before translation (or in English) carry the English name. */
const ENGLISH_ROUTINE_NAME_TO_ID: Readonly<Record<string, string>> = {
  "Pre-meeting brief": "pre-meeting-brief",
  "1:1 prep": "one-on-one-prep",
  "Weekly meeting digest": "weekly-digest",
  "Follow-up reminder": "follow-up-reminder",
  "Monday team brief": "monday-team-brief",
  "Friday wrap": "friday-wrap",
  "Stale commitments": "stale-commitments",
  "Tomorrow’s rundown": "tomorrows-rundown",
  "Waiting on": "waiting-on",
};

export function resolveScheduleCoverId(
  schedule: Pick<Schedule, "name" | "iconUrl" | "context">
): string {
  const context = asScheduleContext(schedule.context);
  if (context?.routineId && getRoutineById(context.routineId)) {
    return context.routineId;
  }

  const byName = ROUTINES.find((routine) => routine.name === schedule.name);
  if (byName) return byName.id;
  const byEnglishName = ENGLISH_ROUTINE_NAME_TO_ID[schedule.name];
  if (byEnglishName) return byEnglishName;

  if (typeof schedule.iconUrl === "string" && schedule.iconUrl.length > 0) {
    return schedule.iconUrl;
  }

  return "fallback";
}

export function matchRoutineForMeetingAction(input: {
  kind?: string;
  intent?: string;
  scheduleKind?: string | null;
}): RoutineDefinition | null {
  if (input.kind === "CREATE_SCHEDULE") {
    if (input.scheduleKind === "ONE_SHOT" || input.intent === "FOLLOW_UP") {
      return getRoutineById("follow-up-reminder") ?? null;
    }
    if (input.scheduleKind === "RECURRING") {
      return getRoutineById("pre-meeting-brief") ?? null;
    }
  }
  if (input.intent === "FOLLOW_UP") {
    return getRoutineById("follow-up-reminder") ?? null;
  }
  if (input.intent === "SCHEDULE") {
    return getRoutineById("pre-meeting-brief") ?? null;
  }
  return null;
}

function asScheduleContext(value: unknown): ScheduleContext | null {
  if (!value || typeof value !== "object") return null;
  return value as ScheduleContext;
}
