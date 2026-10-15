import { t } from "@renderer/lib/i18n";
import {
  codingAgentLabel,
  isCodingAgentProvider,
} from "@shared/lib/implementation";
import type {
  MeetingTrailMessageStep,
  MeetingTrailOrigin,
  MeetingTrailResponse,
  MeetingTrailStep,
  MeetingTrailThread,
} from "@shared/types";

/**
 * Turns the meeting trail into what the rail shows: one node per step, with
 * a provider label, a time relative to the meeting moment, and a link.
 */

export type TrailTone = "lavender" | "mint" | "muted" | "rose";

export type TrailIcon =
  | "decision"
  | "follow_up"
  | "action"
  | "ticket"
  | "message"
  | "link"
  | "schedule"
  | "agent"
  | "pr_open"
  | "pr_merged"
  | "pr_closed";

export interface TrailNode {
  key: string;
  /** Provider or kind, shown as a small-caps label: "LINEAR", "DECIDED". */
  label: string;
  /** "28:31" for the meeting moment, "+12 min" after it. */
  when: string | null;
  title: string;
  /** Mono detail line: "COL-184 · Sara Chen · In progress". */
  meta: string | null;
  /** The words said, for the meeting moment. */
  quote?: string | null;
  tone: TrailTone;
  icon: TrailIcon;
  /** Integration whose logo stands in for the icon. */
  logo?: string | null;
  /** Opens outside the app. */
  href?: string | null;
  /** Opens task detail in the app. */
  taskId?: string | null;
  /** Something is still running at this step. */
  live?: boolean;
}

const ORIGIN_LABEL: Record<MeetingTrailOrigin["kind"], string> = {
  decision: t("Decided"),
  follow_up: t("Follow-up"),
  action: t("Smart action"),
};

const TICKET_PROVIDER_LABEL: Record<string, string> = {
  LINEAR: "Linear",
  JIRA: "Jira",
  ASANA: "Asana",
  MONDAY: "Monday",
  COLLABUTE: t("Task"),
};

const TICKET_STATUS_LABEL: Record<string, string> = {
  BACKLOG: t("Backlog"),
  TODO: t("To do"),
  IN_PROGRESS: t("In progress"),
  IN_REVIEW: t("In review"),
  DONE: t("Done"),
  CANCELED: t("Canceled"),
  CANCELLED: t("Canceled"),
};

const RUN_STATUS_TITLE: Record<string, string> = {
  queued: t("Queued to start"),
  running: t("Working on it"),
  awaiting_pr: t("Opening a pull request"),
  pr_ready: t("Pull request ready"),
  in_review: t("Waiting for review"),
  changes_requested: t("Changes requested"),
  delivered: t("Delivered"),
  failed: t("Couldn't finish"),
  cancelled: t("Canceled"),
};

const LIVE_RUN_STATUSES = new Set(["queued", "running", "awaiting_pr"]);

/** "28:31", or "1:02:05" past the hour. */
export function formatMeetingClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** How long after the meeting moment a step happened: "same minute", "+12 min", "+3 h", "+2 d". */
export function formatOffset(fromMs: number, toMs: number): string {
  const minutes = Math.round((toMs - fromMs) / 60_000);
  if (minutes < 1) return t("same minute");
  if (minutes < 90) return t("+{count} min", { count: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 36) return t("+{count} h", { count: hours });
  return t("+{count} d", { count: Math.round(hours / 24) });
}

function joinMeta(parts: Array<string | null | undefined>): string | null {
  const text = parts
    .filter((part): part is string => Boolean(part?.trim()))
    .join(" · ");
  return text || null;
}

function diffSummary(step: {
  additions: number | null;
  deletions: number | null;
  changedFiles: number | null;
}): string | null {
  const files =
    step.changedFiles === null
      ? null
      : step.changedFiles === 1
        ? t("1 file")
        : t("{count} files", { count: step.changedFiles });
  const lines =
    step.additions === null || step.deletions === null
      ? null
      : `+${step.additions} −${step.deletions}`;
  return joinMeta([files, lines]);
}

export function originNode(origin: MeetingTrailOrigin): TrailNode {
  return {
    key: `origin:${origin.sourceId}`,
    label: ORIGIN_LABEL[origin.kind],
    when:
      origin.startTime === null ? null : formatMeetingClock(origin.startTime),
    title: origin.title,
    meta: origin.speaker,
    quote: origin.quote,
    tone: "lavender",
    icon: origin.kind === "decision" ? "decision" : origin.kind,
  };
}

export function stepNode(step: MeetingTrailStep, index: number): TrailNode {
  const key = `${step.type}:${index}`;
  switch (step.type) {
    case "ticket":
      return {
        key,
        label: TICKET_PROVIDER_LABEL[step.provider] ?? step.provider,
        when: null,
        title: step.title,
        meta: joinMeta([
          step.key,
          step.assignee ?? t("Unassigned"),
          TICKET_STATUS_LABEL[step.status] ?? step.status,
        ]),
        tone: step.status === "DONE" ? "mint" : "lavender",
        icon: "ticket",
        logo:
          step.provider === "COLLABUTE" ? null : step.provider.toLowerCase(),
        href: step.url,
        taskId: step.taskId,
      };
    case "message":
      return messageNode(step, key);
    case "schedule":
      return {
        key,
        label: t("Routine"),
        when: null,
        title: step.name,
        meta: t("Scheduled from this meeting"),
        tone: "lavender",
        icon: "schedule",
      };
    case "agent_run":
      return {
        key,
        label: isCodingAgentProvider(step.provider)
          ? codingAgentLabel(step.provider)
          : step.provider,
        when: null,
        title: RUN_STATUS_TITLE[step.status] ?? step.status,
        meta: step.branch ?? step.repoFullName,
        tone: step.status === "failed" ? "rose" : "lavender",
        icon: "agent",
        logo: isCodingAgentProvider(step.provider) ? step.provider : null,
        href: step.agentUrl,
        live: LIVE_RUN_STATUSES.has(step.status),
      };
    case "pull_request":
      return {
        key,
        label: "GitHub",
        when: null,
        title:
          step.state === "merged"
            ? t("Merged")
            : step.state === "closed"
              ? t("Closed without merging")
              : t("Pull request open"),
        meta: joinMeta([
          step.number === null
            ? null
            : t("PR #{number}", { number: String(step.number) }),
          diffSummary(step),
        ]),
        tone:
          step.state === "merged"
            ? "mint"
            : step.state === "closed"
              ? "muted"
              : "lavender",
        icon:
          step.state === "merged"
            ? "pr_merged"
            : step.state === "closed"
              ? "pr_closed"
              : "pr_open",
        href: step.url,
      };
  }
}

const MESSAGE_LABEL: Record<MeetingTrailMessageStep["channel"], string> = {
  slack: "Slack",
  teams: "Teams",
  email: "Gmail",
  link: t("Link"),
};

/** The gateway sends "Public link" / "Private link" as the target. */
function sharedLinkTitle(target: string): string {
  if (target === "Public link") return t("Shared a public link");
  if (target === "Private link") return t("Shared a private link");
  return t("Shared a {target}", { target: target.toLowerCase() });
}

function messageNode(step: MeetingTrailMessageStep, key: string): TrailNode {
  const base = {
    key,
    label: MESSAGE_LABEL[step.channel],
    when: null,
    meta: null,
    tone: "lavender" as const,
  };
  switch (step.channel) {
    case "email":
      // The app opens a Gmail draft; whether it was sent isn't known.
      return {
        ...base,
        title: t("Gmail draft to {target}", { target: step.target }),
        icon: "message",
        logo: "gmail",
        href: null,
      };
    case "link":
      return {
        ...base,
        title: sharedLinkTitle(step.target),
        icon: "link",
        logo: null,
        href: null,
      };
    default:
      return {
        ...base,
        title: step.target.startsWith("#")
          ? t("Posted to {target}", { target: step.target })
          : t("Sent to {target}", { target: step.target }),
        icon: "message",
        logo: step.channel,
        href: step.url,
      };
  }
}

/** The moment a thread started, as a wall-clock time, when the meeting start is known. */
export function originMomentMs(
  origin: MeetingTrailOrigin,
  meetingStartAt: string | null | undefined
): number | null {
  if (!meetingStartAt || origin.startTime === null) return null;
  const start = Date.parse(meetingStartAt);
  return Number.isNaN(start) ? null : start + origin.startTime * 1000;
}

/** Every node for one thread, steps timed from the meeting moment. */
export function threadNodes(
  thread: MeetingTrailThread,
  meetingStartAt: string | null | undefined
): TrailNode[] {
  const moment = originMomentMs(thread.origin, meetingStartAt);
  return [
    originNode(thread.origin),
    ...thread.steps.map((step, index) => {
      const node = stepNode(step, index);
      const at = Date.parse(step.at);
      return moment === null || Number.isNaN(at)
        ? node
        : { ...node, when: formatOffset(moment, at) };
    }),
  ];
}

/** One line for a collapsed thread: where it got to. */
export function threadSummary(thread: MeetingTrailThread): string {
  const last = thread.steps[thread.steps.length - 1];
  if (!last) return "";
  const node = stepNode(last, thread.steps.length - 1);
  return joinMeta([node.label, node.title]) ?? "";
}

/** Poll while a coding agent is working or a pull request is still open. */
export function isTrailActive(
  trail: MeetingTrailResponse | null | undefined
): boolean {
  if (!trail) return false;
  return trail.threads.some((thread) =>
    thread.steps.some(
      (step) =>
        (step.type === "agent_run" && LIVE_RUN_STATUSES.has(step.status)) ||
        (step.type === "pull_request" && step.state === "open")
    )
  );
}

export function hasTrail(
  trail: MeetingTrailResponse | null | undefined
): trail is MeetingTrailResponse {
  return Boolean(
    trail && (trail.threads.length > 0 || trail.meetingSteps.length > 0)
  );
}
