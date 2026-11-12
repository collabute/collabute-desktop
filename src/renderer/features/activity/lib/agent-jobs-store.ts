import type { AgentJob } from "@shared/agent-jobs";

/**
 * Flow's job list in the renderer, shared by every screen that shows jobs
 * (Activity, Flow home, the chat's job cards): one IPC subscription however
 * many are mounted. The main process pushes the whole list on every
 * `agent-job:updated`.
 */

/** A job looked up by id because it isn't in the list. */
export type AgentJobLookupState = "pending" | "not_found" | "error";

export interface AgentJobsSnapshot {
  jobs: AgentJob[];
  loaded: boolean;
  lookups: Readonly<Record<string, AgentJobLookupState>>;
}

const EMPTY: AgentJobsSnapshot = { jobs: [], loaded: false, lookups: {} };

let snapshot: AgentJobsSnapshot = EMPTY;
const listeners = new Set<() => void>();
let stopIpc: (() => void) | null = null;
/** Goes up on sign-out and account switch; answers from before are dropped. */
let generation = 0;

function api() {
  return typeof window === "undefined"
    ? undefined
    : window.collabute?.agentJobs;
}

function set(next: Partial<AgentJobsSnapshot>): void {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
}

function start(): void {
  const jobsApi = api();
  if (!jobsApi) {
    set({ loaded: true });
    return;
  }
  let live = true;
  const started = generation;
  const unsubscribe = jobsApi.onChange((jobs) => {
    if (live) set({ jobs, loaded: true });
  });
  void jobsApi
    .list()
    .then((jobs) => {
      // A push that arrived first is at least as new.
      if (live && started === generation && !snapshot.loaded) set({ jobs });
    })
    .catch((error) => console.warn("[AgentJobs] list failed", error))
    .finally(() => {
      if (live && started === generation && !snapshot.loaded) {
        set({ loaded: true });
      }
    });
  stopIpc = () => {
    live = false;
    unsubscribe();
  };
}

export function subscribeAgentJobs(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1 && !stopIpc) start();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && stopIpc) {
      stopIpc();
      stopIpc = null;
      snapshot = EMPTY;
    }
  };
}

export function getAgentJobsSnapshot(): AgentJobsSnapshot {
  return snapshot;
}

export function getServerAgentJobsSnapshot(): AgentJobsSnapshot {
  return EMPTY;
}

/**
 * Looks up a job that isn't in the list (it's older than the newest jobs the
 * app loads, or the list hasn't arrived). A found job joins the list in the
 * main process, so it stays live; 404 marks it gone. Errors may be retried.
 */
export function lookupAgentJob(jobId: string): void {
  const current = snapshot.lookups[jobId];
  if (current === "pending" || current === "not_found") return;
  if (snapshot.jobs.some((job) => job.id === jobId)) return;
  const jobsApi = api();
  if (!jobsApi?.get) {
    set({ lookups: { ...snapshot.lookups, [jobId]: "error" } });
    return;
  }
  set({ lookups: { ...snapshot.lookups, [jobId]: "pending" } });
  const asked = generation;
  void jobsApi
    .get(jobId)
    .catch(() => ({ status: "error" as const }))
    .then((result) => {
      // Signed out or switched account since: not this account's answer.
      if (asked !== generation) return;
      const lookups = { ...snapshot.lookups };
      if (result.status === "found") {
        delete lookups[jobId];
        const known = snapshot.jobs.some((job) => job.id === jobId);
        set({
          lookups,
          ...(known ? {} : { jobs: [...snapshot.jobs, result.job] }),
        });
        return;
      }
      lookups[jobId] = result.status;
      set({ lookups });
    });
}

/**
 * Sign-out or account switch: forget the last account's jobs and lookups,
 * and ignore any answer still on its way. The main process clears its list
 * too and pushes the new account's.
 */
export function resetAgentJobsStore(): void {
  generation += 1;
  set({ jobs: [], lookups: {}, loaded: false });
}
