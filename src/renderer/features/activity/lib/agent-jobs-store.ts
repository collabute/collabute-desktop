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

/** While the list hasn't loaded, a failed fetch is tried again this often. */
export const AGENT_JOBS_LIST_RETRY_MS = 15_000;
let retryTimer: number | null = null;

function clearRetry(): void {
  if (retryTimer !== null) window.clearTimeout(retryTimer);
  retryTimer = null;
}

/**
 * Fetches the whole list (first subscriber, and again after a reset, when
 * the screens stay mounted). A push that lands first wins; a failure is
 * retried while nothing has loaded and someone is still subscribed.
 */
function loadList(): void {
  const jobsApi = api();
  if (!jobsApi) return;
  clearRetry();
  const asked = generation;
  const current = () => stopIpc !== null && asked === generation;
  void jobsApi.list().then(
    (jobs) => {
      if (current() && !snapshot.loaded) set({ jobs, loaded: true });
    },
    (error) => {
      console.warn("[AgentJobs] list failed", error);
      if (!current() || snapshot.loaded) return;
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        if (current() && !snapshot.loaded) loadList();
      }, AGENT_JOBS_LIST_RETRY_MS);
    }
  );
}

function start(): void {
  const jobsApi = api();
  if (!jobsApi) {
    set({ loaded: true });
    return;
  }
  let live = true;
  const unsubscribe = jobsApi.onChange((jobs) => {
    if (!live) return;
    clearRetry();
    set({ jobs, loaded: true });
  });
  stopIpc = () => {
    live = false;
    clearRetry();
    unsubscribe();
  };
  loadList();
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
 * ignore any answer still on its way, and load the list again. The main
 * process clears its list too and pushes the new account's.
 */
export function resetAgentJobsStore(): void {
  generation += 1;
  set({ jobs: [], lookups: {}, loaded: false });
  // Screens stay mounted through a switch: load the next account's list
  // rather than wait for a push that may not come.
  if (stopIpc) loadList();
}
