import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { TaskProviderType } from "../../shared/types";
import { trackEvent } from "../lib/analytics/tracker";
import { INTEGRATION_EVENTS, LINEAR_EVENTS } from "../lib/analytics/events";

// Query keys
export const externalTaskKeys = {
  all: ["external-tasks"] as const,
  list: (filters?: { status?: string; providerType?: TaskProviderType }) =>
    [...externalTaskKeys.all, "list", filters] as const,
  detail: (id: string) => [...externalTaskKeys.all, "detail", id] as const,
  autoAssign: (taskId: string) =>
    [...externalTaskKeys.all, "auto-assign", taskId] as const,
};

export const linearKeys = {
  all: ["linear"] as const,
  status: () => [...linearKeys.all, "status"] as const,
  teams: () => [...linearKeys.all, "teams"] as const,
  teamMembers: () => [...linearKeys.all, "team-members"] as const,
};

/** Fetch external tasks with optional filters */
export function useExternalTasks(options?: {
  status?: string;
  providerType?: TaskProviderType;
}) {
  return useQuery({
    queryKey: externalTaskKeys.list(options),
    queryFn: () => window.collabute.externalTasks.list(options),
    retry: 2,
    staleTime: 30_000, // 30 seconds
  });
}

/** Fetch Linear tasks */
export function useLinearTasks() {
  return useExternalTasks({ providerType: "LINEAR" });
}

/** Get external task by ID */
export function useExternalTask(taskId: string) {
  return useQuery({
    queryKey: externalTaskKeys.detail(taskId),
    queryFn: () => window.collabute.externalTasks.get(taskId),
    enabled: Boolean(taskId),
    retry: 1,
  });
}

/** Sync external tasks */
export function useSyncExternalTasks() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.externalTasks.sync(),
    onSuccess: () => {
      trackEvent(LINEAR_EVENTS.SYNC_COMPLETED, {});
      // Invalidate all external task queries to refetch
      queryClient.invalidateQueries({ queryKey: externalTaskKeys.all });
    },
    onError: (error) => {
      trackEvent(LINEAR_EVENTS.SYNC_FAILED, {
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    },
  });
}

/** Get Linear integration status */
export function useLinearStatus() {
  return useQuery({
    queryKey: linearKeys.status(),
    queryFn: () => window.collabute.linear.getStatus(),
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
      // Refresh status after connection
      queryClient.invalidateQueries({ queryKey: linearKeys.status() });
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
      // Reset status and clear tasks
      queryClient.invalidateQueries({ queryKey: linearKeys.status() });
      queryClient.invalidateQueries({ queryKey: linearKeys.teams() });
      queryClient.invalidateQueries({ queryKey: externalTaskKeys.all });
    },
  });
}

/** Get Linear teams — only fetches when connected */
export function useLinearTeams(isConnected: boolean) {
  return useQuery({
    queryKey: linearKeys.teams(),
    queryFn: () => window.collabute.linear.getTeams(),
    enabled: isConnected,
  });
}

/** Set default Linear team */
export function useSetLinearDefaultTeam() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (teamId: string) => window.collabute.linear.setDefaultTeam(teamId),
    onSuccess: () => {
      // Refresh status to show new team
      queryClient.invalidateQueries({ queryKey: linearKeys.status() });
    },
  });
}

/** Get Linear team members (for assignee picker) */
export function useLinearTeamMembers() {
  return useQuery({
    queryKey: linearKeys.teamMembers(),
    queryFn: () => window.collabute.linear.getTeamMembers(),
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
    }) =>
      window.collabute.externalTasks.update(taskId, { assigneeExternalId }),
    onSuccess: (_, { taskId }) => {
      queryClient.invalidateQueries({ queryKey: externalTaskKeys.all });
      queryClient.invalidateQueries({
        queryKey: externalTaskKeys.detail(taskId),
      });
    },
  });
}
