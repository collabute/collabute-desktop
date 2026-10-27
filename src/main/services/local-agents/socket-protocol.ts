import type { MacAgentStart } from "./local-agent-jobs";
import type { LocalAgentId } from "./types";

/** Socket events between Flow (meeting-service) and this Mac's agent runs. */
export const LOCAL_AGENT_SOCKET_EVENTS = {
  CLIENT: { PRESENCE: "local-agents:presence" },
  SERVER: {
    START: "local-agent:start",
    STEER: "local-agent:steer",
    STOP: "local-agent:stop",
    DECISION: "local-agent:decision",
  },
} as const;

export type LocalAgentCommand =
  | ({ type: "start" } & MacAgentStart)
  | { type: "steer"; jobId: string; message: string }
  | { type: "stop"; jobId: string }
  | { type: "decision"; jobId: string; approved: boolean; approvalId?: string };

const AGENT_IDS: readonly LocalAgentId[] = ["codex", "claude", "grok"];

const str = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.trim() && value.length <= max
    ? value
    : null;

/** A server command, checked; null for anything malformed. */
export function parseLocalAgentCommand(
  event: string,
  payload: unknown
): LocalAgentCommand | null {
  if (!payload || typeof payload !== "object") return null;
  const value = payload as Record<string, unknown>;
  const jobId = str(value.jobId, 64);
  if (!jobId) return null;
  switch (event) {
    case LOCAL_AGENT_SOCKET_EVENTS.SERVER.START: {
      const agent = AGENT_IDS.find((id) => id === value.agent);
      const title = str(value.title, 200);
      const task = str(value.task, 10_000);
      const project = str(value.project, 200);
      const computer = value.mode === "computer";
      const continues = str(value.continues, 64);
      const earlier =
        value.previous && typeof value.previous === "object"
          ? (value.previous as Record<string, unknown>)
          : null;
      const previousTask = earlier ? str(earlier.task, 10_000) : null;
      const previousSummary = earlier ? str(earlier.summary, 20_000) : null;
      // Code runs need a project, unless they continue an earlier run's
      // folder; computer-mode runs can do without.
      if (!agent || !title || !task) return null;
      if (!project && !computer && !continues) return null;
      return {
        type: "start",
        jobId,
        agent,
        title,
        task,
        ...(project ? { project } : {}),
        ...(computer ? { mode: "computer" as const } : {}),
        ...(continues ? { continues } : {}),
        ...(previousTask
          ? {
              previous: {
                task: previousTask,
                ...(previousSummary ? { summary: previousSummary } : {}),
              },
            }
          : {}),
      };
    }
    case LOCAL_AGENT_SOCKET_EVENTS.SERVER.STEER: {
      const message = str(value.message, 4_000);
      return message ? { type: "steer", jobId, message } : null;
    }
    case LOCAL_AGENT_SOCKET_EVENTS.SERVER.STOP:
      return { type: "stop", jobId };
    case LOCAL_AGENT_SOCKET_EVENTS.SERVER.DECISION: {
      if (typeof value.approved !== "boolean") return null;
      const approvalId = str(value.approvalId, 100);
      return {
        type: "decision",
        jobId,
        approved: value.approved,
        ...(approvalId ? { approvalId } : {}),
      };
    }
    default:
      return null;
  }
}
