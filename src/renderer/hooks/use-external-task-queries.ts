import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { ExternalTask, TaskProviderType } from "../../shared/types";
import { trackEvent } from "../lib/analytics/tracker";
import {
  INTEGRATION_EVENTS,
  JIRA_EVENTS,
  LINEAR_EVENTS,
} from "../lib/analytics/events";
import { integrationsStatusKeys } from "./use-integrations-status";

// Query keys
export const externalTaskKeys = {
  all: ["external-tasks"] as const,
  list: (filters?: { status?: string; providerType?: TaskProviderType }) =>
    [...externalTaskKeys.all, "list", filters] as const,
  detail: (id: string) => [...externalTaskKeys.all, "detail", id] as const,
  autoAssign: (taskId: string) =>
    [...externalTaskKeys.all, "auto-assign", taskId] as const,
  syncStatus: () => [...externalTaskKeys.all, "sync-status"] as const,
};

export const linearKeys = {
  all: ["linear"] as const,
  status: () => [...linearKeys.all, "status"] as const,
  teams: () => [...linearKeys.all, "teams"] as const,
  teamMembers: () => [...linearKeys.all, "team-members"] as const,
};

const extractErrorCode = (error: unknown): string | null => {
  if (!(error instanceof Error)) return null;
  const match = error.message.match(/^\[([A-Z_]+)\]/);
  return match?.[1] ?? null;
};

/** Fetch external tasks with optional filters
 * Seeds individual detail caches from list items so task detail page renders instantly
 */
export function useExternalTasks(
  options?: {
    status?: string;
    providerType?: TaskProviderType;
  },
  enabled = true
) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: externalTaskKeys.list(options),
    queryFn: () => window.collabute.externalTasks.list(options),
    enabled,
    retry: 2,
    staleTime: 2 * 60 * 1000, // 2 minutes — sync events invalidate on change
    gcTime: 10 * 60 * 1000,
    select: (tasks: ExternalTask[]) => {
      // Seed individual detail caches from list items — task detail page renders instantly
      for (const task of tasks) {
        queryClient.setQueryData<ExternalTask | null>(
          externalTaskKeys.detail(task.id),
          (existing) => existing ?? task
        );
      }
      return tasks;
    },
  });
}

/** Get external task by ID */
export function useExternalTask(taskId: string) {
  return useQuery({
    queryKey: externalTaskKeys.detail(taskId),
    queryFn: () => window.collabute.externalTasks.get(taskId),
    enabled: Boolean(taskId),
    staleTime: 60 * 1000, // 1 minute
    gcTime: 10 * 60 * 1000,
    retry: 1,
  });
}

/** Sync external tasks */
export function useSyncExternalTasks(providerType?: "LINEAR" | "JIRA") {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.externalTasks.sync(providerType),
    onSuccess: () => {
      const events = providerType === "JIRA" ? JIRA_EVENTS : LINEAR_EVENTS;
      trackEvent(events.SYNC_COMPLETED, {});
      queryClient.invalidateQueries({ queryKey: externalTaskKeys.all });
    },
    onError: (error) => {
      const events = providerType === "JIRA" ? JIRA_EVENTS : LINEAR_EVENTS;
      trackEvent(events.SYNC_FAILED, {
        errorMessage: error instanceof Error ? error.message : String(error),
        errorCode: extractErrorCode(error) ?? undefined,
      });
    },
  });
}

/** Get Linear integration status */
export function useLinearStatus() {
  return useQuery({
    queryKey: linearKeys.status(),
    queryFn: () => window.collabute.linear.getStatus(),
    staleTime: 3 * 60 * 1000, // 3 minutes
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

/** Connect Linear */
export function useConnectLinear() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.linear.connect(),
    onSuccess: () => {
      trackEvent(INTEGRATION_EVENTS.CONNECTED_LINEAR, {});
      trackEvent(INTEGRATION_EVENTS.COMPLETED_SETUP, {
        integrationType: "linear",
      });
      // Refresh Linear status + integrations snapshot
      queryClient.invalidateQueries({ queryKey: linearKeys.status() });
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
    },
    onError: (error) => {
      trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
        integrationType: "linear",
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    },
  });
}

/** Disconnect Linear */
export function useDisconnectLinear() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.linear.disconnect(),
    onSuccess: () => {
      trackEvent(LINEAR_EVENTS.DISCONNECTED, {});
      // Reset status, clear tasks, and refresh integrations snapshot
      queryClient.invalidateQueries({ queryKey: linearKeys.status() });
      queryClient.invalidateQueries({ queryKey: linearKeys.teams() });
      queryClient.removeQueries({ queryKey: externalTaskKeys.all });
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
    },
  });
}

/** Get Linear teams — only fetches when connected */
export function useLinearTeams(isConnected: boolean) {
  return useQuery({
    queryKey: linearKeys.teams(),
    queryFn: () => window.collabute.linear.getTeams(),
    enabled: isConnected,
    retry: (failureCount, error) => {
      if (
        error instanceof Error &&
        /\[LINEAR_TEAMS_403\]/.test(error.message)
      ) {
        return false;
      }
      return failureCount < 2;
    },
    staleTime: 10 * 60 * 1000, // 10 minutes — teams rarely change
    gcTime: 30 * 60 * 1000,
  });
}

/** Set default Linear team */
export function useSetLinearDefaultTeam() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (teamId: string) =>
      window.collabute.linear.setDefaultTeam(teamId),
    onSuccess: () => {
      // Refresh both Linear status and integrations snapshot so sidebar + settings update
      queryClient.invalidateQueries({ queryKey: linearKeys.status() });
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
    },
  });
}

/** Get Linear team members (for assignee picker) */
export function useLinearTeamMembers(enabled = true) {
  return useQuery({
    queryKey: linearKeys.teamMembers(),
    queryFn: () => window.collabute.linear.getTeamMembers(),
    enabled,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

/** Fetch AI auto-assign suggestions for a task (on-demand) */
export function useAutoAssignSuggestions(taskId: string) {
  return useQuery({
    queryKey: externalTaskKeys.autoAssign(taskId),
    queryFn: () => window.collabute.externalTasks.autoAssign(taskId),
    enabled: false, // Only fetch on refetch()
    staleTime: 10 * 60 * 1000, // 10 minutes — survives tab switches
    gcTime: 30 * 60 * 1000, // 30 minutes
  });
}

/** Assign a task (update assignee in provider) */
export function useAssignTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      taskId,
      assigneeExternalId,
    }: {
      taskId: string;
      assigneeExternalId: string;
    }) => window.collabute.externalTasks.update(taskId, { assigneeExternalId }),
    onSuccess: (_, { taskId }) => {
      queryClient.invalidateQueries({ queryKey: externalTaskKeys.all });
      queryClient.invalidateQueries({
        queryKey: externalTaskKeys.detail(taskId),
      });
    },
  });
}

/** Update task details in provider */
export function useUpdateExternalTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      taskId,
      updates,
    }: {
      taskId: string;
      updates: Record<string, unknown>;
    }) => window.collabute.externalTasks.update(taskId, updates),
    onSuccess: (task, { taskId, updates }) => {
      if (!task) {
        queryClient.invalidateQueries({ queryKey: externalTaskKeys.all });
        return;
      }

      // Provider PATCH may not echo back all fields — merge sent updates
      // so values like description aren't lost from the cache.
      // If we sent a non-null value but the API echoed null, keep what we sent.
      const merged: ExternalTask = { ...task };
      if (
        "description" in updates &&
        updates.description != null &&
        merged.description == null
      ) {
        merged.description = updates.description as string;
      }

      queryClient.setQueryData(externalTaskKeys.detail(taskId), merged);
      queryClient.setQueriesData(
        { queryKey: ["external-tasks", "list"] },
        (existing: ExternalTask[] | undefined) =>
          existing?.map((item) => (item.id === taskId ? merged : item))
      );
    },
  });
}

/** Poll sync status — refetches tasks when sync completes */
export function useExternalTasksSyncStatus(enabled = true) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: externalTaskKeys.syncStatus(),
    queryFn: () => window.collabute.externalTasks.getSyncStatus(),
    enabled,
    refetchInterval: (query) => {
      // Poll every 5s while sync is in progress, otherwise every 30s
      const inProgress = query.state.data?.inProgress;
      return inProgress ? 5_000 : 30_000;
    },
    select: (data) => {
      // When sync transitions from in-progress to done, refetch tasks
      return data;
    },
    structuralSharing: (prev, next) => {
      const wasInProgress = (prev as { inProgress: boolean } | undefined)
        ?.inProgress;
      const isNowDone = !(next as { inProgress: boolean }).inProgress;

      if (wasInProgress && isNowDone) {
        // Sync just completed — invalidate all task queries including details
        queryClient.invalidateQueries({ queryKey: externalTaskKeys.all });
      }

      return next;
    },
  });
}
