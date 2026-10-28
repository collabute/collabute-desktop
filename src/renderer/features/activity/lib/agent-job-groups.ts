import { isActiveJob, type AgentJob } from "@shared/agent-jobs";

export interface AgentJobGroups {
  /** Waiting on the user: a question or an approval. */
  needsYou: AgentJob[];
  queuedOrRunning: AgentJob[];
  /** Done, failed or cancelled, newest first. */
  finished: AgentJob[];
}

function finishedAt(job: AgentJob): number {
  return Date.parse(job.finishedAt ?? job.createdAt) || 0;
}

/** Splits jobs the way Activity and Flow home list them. */
export function groupAgentJobs(jobs: readonly AgentJob[]): AgentJobGroups {
  const needsYou: AgentJob[] = [];
  const queuedOrRunning: AgentJob[] = [];
  const finished: AgentJob[] = [];
  for (const job of jobs) {
    if (job.status === "needs_you") needsYou.push(job);
    else if (isActiveJob(job)) queuedOrRunning.push(job);
    else finished.push(job);
  }
  const newestFirst = (a: AgentJob, b: AgentJob) =>
    Date.parse(b.createdAt) - Date.parse(a.createdAt);
  needsYou.sort(newestFirst);
  queuedOrRunning.sort(newestFirst);
  finished.sort((a, b) => finishedAt(b) - finishedAt(a));
  return { needsYou, queuedOrRunning, finished };
}

/** Jobs that finished after `since` (ms), newest first: "While you were away". */
export function jobsFinishedSince(
  jobs: readonly AgentJob[],
  since: number
): AgentJob[] {
  return groupAgentJobs(jobs).finished.filter(
    (job) => job.status !== "cancelled" && finishedAt(job) > since
  );
}
