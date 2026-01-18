import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { ExternalTask, TaskProviderType } from "../../shared/types";

// Query keys
export const externalTaskKeys = {
  all: ["external-tasks"] as const,
  list: (filters?: { status?: string; providerType?: TaskProviderType }) =>
    [...externalTaskKeys.all, "list", filters] as const,
  detail: (id: string) => [...externalTaskKeys.all, "detail", id] as const,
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
  });
}

/** Sync external tasks */
export function useSyncExternalTasks() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.externalTasks.sync(),
    onSuccess: () => {
      // Invalidate all external task queries to refetch
      queryClient.invalidateQueries({ queryKey: externalTaskKeys.all });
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
      // Refresh status after connection
      queryClient.invalidateQueries({ queryKey: linearKeys.status() });
    },
  });
}

/** Disconnect Linear */
export function useDisconnectLinear() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.linear.disconnect(),
    onSuccess: () => {
      // Reset status and clear tasks
      queryClient.invalidateQueries({ queryKey: linearKeys.status() });
      queryClient.invalidateQueries({ queryKey: linearKeys.teams() });
      queryClient.invalidateQueries({ queryKey: externalTaskKeys.all });
    },
  });
}

/** Get Linear teams */
export function useLinearTeams() {
  return useQuery({
    queryKey: linearKeys.teams(),
    queryFn: () => window.collabute.linear.getTeams(),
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
