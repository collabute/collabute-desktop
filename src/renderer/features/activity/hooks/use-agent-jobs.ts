import { useCallback, useSyncExternalStore } from "react";
import type { AgentJob, AgentJobAction } from "@shared/agent-jobs";
import {
  getAgentJobsSnapshot,
  getServerAgentJobsSnapshot,
  subscribeAgentJobs,
  type AgentJobLookupState,
} from "../lib/agent-jobs-store";

/**
 * Flow's background jobs, live from the main process (the same list the
 * notch tray shows). `act` approves, denies, stops, opens or watches one.
 * Every caller shares one subscription (agent-jobs-store).
 */
export function useAgentJobs(): {
  jobs: AgentJob[];
  loaded: boolean;
  /** Jobs looked up by id because they weren't in the list. */
  lookups: Readonly<Record<string, AgentJobLookupState>>;
  act: (action: AgentJobAction, jobId: string) => Promise<void>;
} {
  const { jobs, loaded, lookups } = useSyncExternalStore(
    subscribeAgentJobs,
    getAgentJobsSnapshot,
    getServerAgentJobsSnapshot
  );

  const act = useCallback(async (action: AgentJobAction, jobId: string) => {
    try {
      await window.collabute.agentJobs.act(action, jobId);
    } catch (error) {
      console.warn(`[AgentJobs] ${action} failed`, error);
    }
  }, []);

  return { jobs, loaded, lookups, act };
}
