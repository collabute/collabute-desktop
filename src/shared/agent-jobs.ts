/**
 * Background jobs the voice agent runs (mirrors meeting-service
 * src/agent-jobs/agent-jobs.types.ts AgentJobDto).
 */
export type AgentJobStatus =
  | "queued"
  | "running"
  | "needs_you"
  | "done"
  | "failed"
  | "cancelled";

export interface AgentJob {
  id: string;
  title: string;
  status: AgentJobStatus;
  /** One short line: the current step, the question, or the result. */
  detail: string | null;
  progress: number | null;
  /** The job's own chat session, opened as its receipt. */
  conversationId: string;
  /** What Sarah says when it finishes. */
  spokenSummary: string | null;
  /** Set while the job waits on the user. */
  approval: { kind: string; question: string } | null;
  error: string | null;
  /** Working in a cloud browser right now: Watch shows it. */
  watchable: boolean;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

const STATUSES = new Set<AgentJobStatus>([
  "queued",
  "running",
  "needs_you",
  "done",
  "failed",
  "cancelled",
]);

export function isActiveJob(job: Pick<AgentJob, "status">): boolean {
  return (
    job.status === "queued" ||
    job.status === "running" ||
    job.status === "needs_you"
  );
}

/** A job from the API or a socket push; null for anything malformed. */
export function parseAgentJob(value: unknown): AgentJob | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== "string" || typeof v.title !== "string") return null;
  if (
    typeof v.status !== "string" ||
    !STATUSES.has(v.status as AgentJobStatus)
  ) {
    return null;
  }
  if (typeof v.conversationId !== "string") return null;
  const text = (key: string) =>
    typeof v[key] === "string" ? (v[key] as string) : null;
  const approval =
    v.approval && typeof v.approval === "object"
      ? (v.approval as Record<string, unknown>)
      : null;
  return {
    id: v.id,
    title: v.title,
    status: v.status as AgentJobStatus,
    detail: text("detail"),
    progress: typeof v.progress === "number" ? v.progress : null,
    conversationId: v.conversationId,
    spokenSummary: text("spokenSummary"),
    approval:
      approval && typeof approval.question === "string"
        ? {
            kind: typeof approval.kind === "string" ? approval.kind : "action",
            question: approval.question,
          }
        : null,
    error: text("error"),
    watchable: v.watchable === true,
    createdAt: text("createdAt") ?? new Date(0).toISOString(),
    startedAt: text("startedAt"),
    finishedAt: text("finishedAt"),
  };
}

/** The most of an approval's preview carried in its question. */
export const APPROVAL_PREVIEW_CAP = 4_000;
const PREVIEW_MARK = "\n\n“";

/**
 * An approval question with what it acts on (the command, text or script),
 * as one string the server keeps: `Allow it?\n\n“…”`. `approvalParts`
 * splits it again, so only the question is said out loud.
 */
export function approvalWithPreview(
  question: string,
  preview?: string
): string {
  const text = preview?.trim();
  if (!text) return question;
  const shown =
    text.length > APPROVAL_PREVIEW_CAP
      ? `${text.slice(0, APPROVAL_PREVIEW_CAP)}… (+${text.length - APPROVAL_PREVIEW_CAP} more characters)`
      : text;
  return `${question}${PREVIEW_MARK}${shown}”`;
}

export function approvalParts(question: string): {
  ask: string;
  preview?: string;
} {
  const at = question.indexOf(PREVIEW_MARK);
  if (at < 0) return { ask: question };
  const preview = question
    .slice(at + PREVIEW_MARK.length)
    .replace(/”$/, "")
    .trim();
  return { ask: question.slice(0, at).trim(), ...(preview ? { preview } : {}) };
}

/** What the main window can do to a job (the notch tray's buttons). */
export type AgentJobAction = "approve" | "deny" | "cancel" | "open" | "watch";

/** A job list from IPC; malformed rows are dropped. */
export function parseAgentJobList(value: unknown): AgentJob[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(parseAgentJob)
    .filter((job): job is AgentJob => job !== null);
}

/**
 * One job looked up by id (GET /api/agent-jobs/:id): found, gone for good
 * (404), or unknown for now (offline, signed out, server error).
 */
export type AgentJobLookup =
  | { status: "found"; job: AgentJob }
  | { status: "not_found" }
  | { status: "error" };

/** A lookup from IPC; anything malformed counts as an error. */
export function parseAgentJobLookup(value: unknown): AgentJobLookup {
  if (!value || typeof value !== "object") return { status: "error" };
  const v = value as { status?: unknown; job?: unknown };
  if (v.status === "not_found") return { status: "not_found" };
  if (v.status === "found") {
    const job = parseAgentJob(v.job);
    if (job) return { status: "found", job };
  }
  return { status: "error" };
}
