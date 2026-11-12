import type { AgentJob } from "@shared/agent-jobs";
import type { Artifact } from "@renderer/features/chat/components/types";

/**
 * A job the chat started on the user's Mac (meeting-service
 * src/chat/mac-agent-tools.ts). A successful start returns
 * `{ started: true, jobId, agent, project? | continues? }`; the card follows
 * that job live through the app's job list (`useAgentJobs`).
 */
export const MAC_AGENT_JOB_TOOLS = [
  "delegateToAgent",
  "followUpAgentJob",
] as const;

export const MAC_AGENT_JOB_ARTIFACT_TYPE = "mac_agent_job" as const;

export function isMacAgentJobTool(toolName: string | undefined): boolean {
  return (MAC_AGENT_JOB_TOOLS as readonly string[]).includes(toolName ?? "");
}

export interface MacAgentJobRef {
  jobId: string;
  /** "Claude Code", "Codex", …: the label the tool returned. */
  agent?: string;
  project?: string;
  /** A follow-up: the earlier job's title. */
  continues?: string;
  /** From the tool call, for when the job is gone. */
  title?: string;
  /** Rebuilt from local storage when the chat was reopened. */
  restored?: boolean;
}

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

/** The job a tool result (or a card's data) points at; null without a jobId. */
export function parseMacAgentJobRef(data: unknown): MacAgentJobRef | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const record = data as Record<string, unknown>;
  const jobId = text(record.jobId);
  if (!jobId) return null;
  const agent = text(record.agent);
  const project = text(record.project);
  const continues = text(record.continues);
  const title = text(record.title);
  return {
    jobId,
    ...(agent ? { agent } : {}),
    ...(project ? { project } : {}),
    ...(continues ? { continues } : {}),
    ...(title ? { title } : {}),
    ...(record.restored === true ? { restored: true } : {}),
  };
}

/**
 * A Mac-job tool result gets a card only when it started a job. Everything
 * else (no agent signed in, pick a project, words passed to a running job)
 * is said in the reply.
 */
export function shouldHideMacAgentJobResult(
  toolName: string,
  result: unknown
): boolean {
  return isMacAgentJobTool(toolName) && parseMacAgentJobRef(result) === null;
}

// ---------------------------------------------------------------------------
// Card state

/** Where the card's job stands when it isn't in the app's job list. */
export type MacAgentJobLookup = "pending" | "not_found" | "error" | undefined;

export type MacAgentJobCardState =
  /** Looking for the job, or the app can't reach the server right now. */
  | { kind: "checking" }
  /** Started this turn; the job hasn't reached the app's list yet. */
  | { kind: "starting" }
  /** The server says this job doesn't exist (any more). */
  | { kind: "unavailable" }
  | { kind: "queued"; job: AgentJob }
  | { kind: "running"; job: AgentJob; since: number }
  | {
      kind: "needs_you";
      job: AgentJob;
      question: string | null;
      /** The job has an approval the app can answer. */
      answerable: boolean;
      /** The agent asked a question: answered in words, not yes or no. */
      isQuestion: boolean;
    }
  | { kind: "done"; job: AgentJob; result: string | null }
  | { kind: "failed"; job: AgentJob; reason: string | null }
  | { kind: "stopped"; job: AgentJob };

export function macAgentJobCardState({
  job,
  lookup,
  restored,
}: {
  job: AgentJob | undefined;
  /** The by-id lookup for a job missing from the list. */
  lookup: MacAgentJobLookup;
  restored: boolean;
}): MacAgentJobCardState {
  if (!job) {
    if (lookup === "not_found") return { kind: "unavailable" };
    if (lookup === "error" || restored) return { kind: "checking" };
    return { kind: "starting" };
  }
  switch (job.status) {
    case "queued":
      return { kind: "queued", job };
    case "running": {
      const started = Date.parse(job.startedAt ?? job.createdAt);
      return {
        kind: "running",
        job,
        since: Number.isFinite(started) ? started : Date.now(),
      };
    }
    case "needs_you":
      return {
        kind: "needs_you",
        job,
        question: job.approval?.question ?? job.detail,
        answerable: job.approval !== null,
        isQuestion: job.approval?.kind === "question",
      };
    case "done":
      return { kind: "done", job, result: job.detail ?? job.spokenSummary };
    case "failed":
      return { kind: "failed", job, reason: job.error ?? job.detail };
    case "cancelled":
      return { kind: "stopped", job };
  }
}

/** "4:07" for a running job; hours roll into minutes like the recorder's timer. */
export function formatJobElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${(seconds % 60).toString().padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Reopening a chat
//
// The server keeps a home chat's text and a few display parts, and drops
// display parts it doesn't know. So the jobs a reply started are kept on this
// Mac, per chat, and put back as cards when the chat loads. Saved messages
// get new ids on every sync, so a reply is found by its place among the
// chat's assistant replies and its text: both must match.

export interface MacAgentJobAnchor {
  /** Which assistant reply in the saved chat: 0 for the first. */
  assistantIndex: number;
  /** Hash of the start of that reply's saved text. */
  textKey: string;
  jobs: MacAgentJobRef[];
}

const ANCHOR_TEXT_LENGTH = 1_000;

/** FNV-1a over the start of the saved reply: stable across the server's cap. */
export function macAgentJobTextKey(content: string): string {
  const source = content.trim().slice(0, ANCHOR_TEXT_LENGTH);
  let hash = 0x811c9dc5;
  for (let i = 0; i < source.length; i++) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${source.length}:${(hash >>> 0).toString(36)}`;
}

/** The Mac jobs a message's cards follow, in order, without duplicates. */
export function macAgentJobRefsOf(
  artifacts: readonly Artifact[] | undefined
): MacAgentJobRef[] {
  const seen = new Set<string>();
  const refs: MacAgentJobRef[] = [];
  for (const artifact of artifacts ?? []) {
    if (
      artifact.type !== MAC_AGENT_JOB_ARTIFACT_TYPE ||
      artifact.status !== "complete"
    ) {
      continue;
    }
    const ref = parseMacAgentJobRef(artifact.data);
    if (!ref || seen.has(ref.jobId)) continue;
    seen.add(ref.jobId);
    const { restored: _restored, ...kept } = ref;
    refs.push(kept);
  }
  return refs;
}

export function macAgentJobArtifact(ref: MacAgentJobRef): Artifact {
  return {
    id: `restored-mac-job-${ref.jobId}`,
    type: MAC_AGENT_JOB_ARTIFACT_TYPE,
    status: "complete",
    toolName: MAC_AGENT_JOB_TOOLS[0],
    data: { ...ref, restored: true },
  };
}

/**
 * Cards for a loaded chat, by message index. An anchor lands only on the
 * assistant reply at its place whose text also matches.
 */
export function restoreMacAgentJobArtifacts(
  messages: ReadonlyArray<{ role: string; content: string }>,
  anchors: readonly MacAgentJobAnchor[]
): Map<number, Artifact[]> {
  const restored = new Map<number, Artifact[]>();
  if (anchors.length === 0) return restored;
  let assistantIndex = -1;
  messages.forEach((message, index) => {
    if (message.role !== "assistant") return;
    assistantIndex += 1;
    const anchor = anchors.find(
      (entry) =>
        entry.assistantIndex === assistantIndex &&
        entry.textKey === macAgentJobTextKey(message.content)
    );
    if (anchor) restored.set(index, anchor.jobs.map(macAgentJobArtifact));
  });
  return restored;
}

// Local store, one key per signed-in user:
// { [sessionId]: MacAgentJobAnchor[] }, newest chats last. Kept across
// sign-out and account switches; another account never loads these chats.

export const MAC_AGENT_JOB_STORAGE_PREFIX = "collabute.chat.macAgentJobs.v2";
/** The first, unscoped key (dev builds only): dropped, never adopted. */
export const LEGACY_MAC_AGENT_JOB_STORAGE_KEY =
  "collabute.chat.macAgentJobs.v1";
const MAX_STORED_SESSIONS = 100;

type StoredAnchors = Record<string, MacAgentJobAnchor[]>;

let anchorsUserId: string | null = null;

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function macAgentJobStorageKey(userId: string): string {
  return `${MAC_AGENT_JOB_STORAGE_PREFIX}:${userId}`;
}

/**
 * Whose cards are read and saved. Null while signed out: nothing is read
 * or written then.
 */
export function setMacAgentJobAnchorsUser(userId: string | null): void {
  anchorsUserId = userId;
  try {
    storage()?.removeItem(LEGACY_MAC_AGENT_JOB_STORAGE_KEY);
  } catch {
    // Unavailable storage: nothing to drop.
  }
}

function readAll(): StoredAnchors {
  if (!anchorsUserId) return {};
  const raw = storage()?.getItem(macAgentJobStorageKey(anchorsUserId));
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as StoredAnchors)
      : {};
  } catch {
    return {};
  }
}

function writeAll(all: StoredAnchors): void {
  if (!anchorsUserId) return;
  try {
    storage()?.setItem(
      macAgentJobStorageKey(anchorsUserId),
      JSON.stringify(all)
    );
  } catch {
    // Full or unavailable storage: the cards just won't come back on reopen.
  }
}

function isAnchor(value: unknown): value is MacAgentJobAnchor {
  if (!value || typeof value !== "object") return false;
  const anchor = value as {
    assistantIndex?: unknown;
    textKey?: unknown;
    jobs?: unknown;
  };
  return (
    Number.isInteger(anchor.assistantIndex) &&
    typeof anchor.textKey === "string" &&
    Array.isArray(anchor.jobs)
  );
}

export function readMacAgentJobAnchors(sessionId: string): MacAgentJobAnchor[] {
  const stored = readAll()[sessionId];
  if (!Array.isArray(stored)) return [];
  return stored.filter(isAnchor).map((anchor) => ({
    assistantIndex: anchor.assistantIndex,
    textKey: anchor.textKey,
    jobs: anchor.jobs
      .map(parseMacAgentJobRef)
      .filter((ref): ref is MacAgentJobRef => ref !== null),
  }));
}

/** Replaces a chat's anchors with the ones from its latest saved snapshot. */
export function saveMacAgentJobAnchors(
  sessionId: string,
  anchors: readonly MacAgentJobAnchor[]
): void {
  if (!anchorsUserId) return;
  const all = readAll();
  const had = sessionId in all;
  if (anchors.length === 0) {
    if (!had) return;
    delete all[sessionId];
    writeAll(all);
    return;
  }
  delete all[sessionId];
  all[sessionId] = [...anchors];
  const sessions = Object.keys(all);
  for (const old of sessions.slice(0, -MAX_STORED_SESSIONS)) delete all[old];
  writeAll(all);
}

export function forgetMacAgentJobAnchors(sessionId: string): void {
  saveMacAgentJobAnchors(sessionId, []);
}
