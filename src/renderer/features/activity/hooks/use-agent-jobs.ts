import { useCallback, useEffect, useState } from "react";
import type { AgentJob, AgentJobAction } from "@shared/agent-jobs";

/**
 * Flow's background jobs, live from the main process (the same list the
 * notch tray shows). `act` approves, denies, stops, opens or watches one.
 */
export function useAgentJobs(): {
  jobs: AgentJob[];
  loaded: boolean;
  act: (action: AgentJobAction, jobId: string) => Promise<void>;
} {
  const [jobs, setJobs] = useState<AgentJob[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const api = window.collabute.agentJobs;
    if (!api) {
      setLoaded(true);
      return;
    }
    let cancelled = false;
    const unsubscribe = api.onChange((next) => {
      if (cancelled) return;
      setJobs(next);
      setLoaded(true);
    });
    void api
      .list()
      .then((next) => {
        if (!cancelled) setJobs(next);
      })
      .catch((error) => console.warn("[AgentJobs] list failed", error))
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const act = useCallback(async (action: AgentJobAction, jobId: string) => {
    try {
      await window.collabute.agentJobs.act(action, jobId);
    } catch (error) {
      console.warn(`[AgentJobs] ${action} failed`, error);
    }
  }, []);

  return { jobs, loaded, act };
}
