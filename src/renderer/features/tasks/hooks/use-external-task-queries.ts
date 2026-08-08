import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ExternalTask,
  ExternalTasksListOptions,
  ExternalTasksSyncOptions,
  ExternalTaskSyncStatus,
  TaskProviderType,
} from "@shared/types";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import {
  INTEGRATION_EVENTS,
  JIRA_EVENTS,
  LINEAR_EVENTS,
} from "@renderer/lib/analytics/events";
import { integrationsStatusKeys } from "@renderer/features/integrations/hooks/use-integrations-status";
import {
  EXTERNAL_TASK_PAGE_SIZE,
  getExternalTasksNextPageParam,
  isExternalTaskSyncStale,
} from "@renderer/features/tasks/lib/external-task-sync-utils";

export const externalTaskKeys = {
  all: ["external-tasks"] as const,
  list: (filters?: ExternalTasksListOptions) =>
    [...externalTaskKeys.all, "list", filters] as const,
  infinite: (filters?: ExternalTasksListOptions) =>
    [...externalTaskKeys.all, "infinite", filters] as const,
  detail: (id: string) => [...externalTaskKeys.all, "detail", id] as const,
  autoAssign: (taskId: string) =>
    [...externalTaskKeys.all, "auto-assign", taskId] as const,
  syncStatus: (providerType?: TaskProviderType) =>
    [...externalTaskKeys.all, "sync-status", providerType] as const,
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

function seedTaskDetailCache(
  queryClient: ReturnType<typeof useQueryClient>,
  tasks: ExternalTask[]
) {
  for (const task of tasks) {
    queryClient.setQueryData<ExternalTask | null>(
      externalTaskKeys.detail(task.id),
      (existing) => existing ?? task
    );
  }
}

/** Lightweight list fetch — first page + total (sidebar counts, prefetch) */
export function useExternalTasks(
  options?: ExternalTasksListOptions,
  enabled = true
) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: externalTaskKeys.list(options),
    queryFn: () =>
      window.collabute.externalTasks.list({
        excludeCompleted: true,
        limit: options?.limit ?? EXTERNAL_TASK_PAGE_SIZE,
        offset: options?.offset ?? 0,
        ...options,
      }),
    enabled,
    retry: 2,
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    select: (page) => {
      seedTaskDetailCache(queryClient, page.tasks);
      return page;
    },
  });
}

/** Paginated task list for Tasks tab */
export function useExternalTasksInfinite(
  options?: Omit<ExternalTasksListOptions, "limit" | "offset">,
  enabled = true
) {
  const queryClient = useQueryClient();

  return useInfiniteQuery({
    queryKey: externalTaskKeys.infinite(options),
    queryFn: ({ pageParam = 0 }) =>
      window.collabute.externalTasks.list({
        excludeCompleted: true,
        limit: EXTERNAL_TASK_PAGE_SIZE,
        offset: pageParam,
        ...options,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages, lastPageParam) =>
      getExternalTasksNextPageParam(lastPage, allPages, lastPageParam),
    enabled,
    retry: 2,
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    select: (data) => {
      for (const page of data.pages) {
        seedTaskDetailCache(queryClient, page.tasks);
      }
      return data;
    },
  });
}

/** Get external task by ID */
export function useExternalTask(
  taskId: string,
  options?: { pollWhileOpen?: boolean }
) {
  return useQuery({
    queryKey: externalTaskKeys.detail(taskId),
    queryFn: () => window.collabute.externalTasks.get(taskId),
    enabled: Boolean(taskId),
    staleTime: 15_000,
    gcTime: 10 * 60 * 1000,
    retry: 1,
    refetchInterval: options?.pollWhileOpen ? 15_000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

/** Queue external task sync (does not invalidate until sync completes) */
export function useSyncExternalTasks(providerType?: TaskProviderType) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (options?: ExternalTasksSyncOptions) =>
      window.collabute.externalTasks.sync({
        providerType: options?.providerType ?? providerType,
        fullSync: options?.fullSync ?? false,
      }),
    onSuccess: (_data, variables) => {
      const resolvedProvider =
        variables?.providerType ?? providerType ?? "LINEAR";
      const events =
        resolvedProvider === "JIRA" ? JIRA_EVENTS : LINEAR_EVENTS;
      trackEvent(events.SYNC_STARTED, {
        fullSync: variables?.fullSync ?? false,
      });
      // The sync runs async on the backend; refetch the status right away so
      // the 5s in-progress poll cadence kicks in instead of waiting up to 30s.
      void queryClient.invalidateQueries({
        queryKey: externalTaskKeys.syncStatus(resolvedProvider),
      });
    },
    onError: (error, variables) => {
      const resolvedProvider =
        variables?.providerType ?? providerType ?? "LINEAR";
      const events =
        resolvedProvider === "JIRA" ? JIRA_EVENTS : LINEAR_EVENTS;
      trackEvent(events.SYNC_FAILED, {
        errorMessage: error instanceof Error ? error.message : String(error),
        errorCode: extractErrorCode(error) ?? undefined,
      });
    },
  });
}

/** Poll sync status — invalidates tasks when sync completes */
export function useExternalTasksSyncStatus(
  enabled = true,
  providerType?: TaskProviderType
) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: externalTaskKeys.syncStatus(providerType),
    queryFn: () => window.collabute.externalTasks.getSyncStatus(providerType),
    enabled: enabled && Boolean(providerType),
    refetchInterval: (query) => {
      const inProgress = query.state.data?.inProgress;
      return inProgress ? 5_000 : 30_000;
    },
    structuralSharing: (prev, next) => {
      const wasInProgress = (prev as ExternalTaskSyncStatus | undefined)
        ?.inProgress;
      const isNowDone = !(next as ExternalTaskSyncStatus).inProgress;

      if (wasInProgress && isNowDone) {
        queryClient.invalidateQueries({ queryKey: externalTaskKeys.all });
        queryClient.invalidateQueries({
          queryKey: integrationsStatusKeys.snapshot(),
        });
      }

      return next;
    },
  });
}

/** Get Linear integration status */
export function useLinearStatus() {
  return useQuery({
    queryKey: linearKeys.status(),
    queryFn: () => window.collabute.linear.getStatus(),
    staleTime: 3 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    retry: 2,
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
    staleTime: 10 * 60 * 1000,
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
    staleTime: 5 * 60 * 1000,
  });
}

/** Fetch AI auto-assign suggestions for a task (on-demand) */
export function useAutoAssignSuggestions(taskId: string) {
  return useQuery({
    queryKey: externalTaskKeys.autoAssign(taskId),
    queryFn: () => window.collabute.externalTasks.autoAssign(taskId),
    enabled: false,
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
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
        { queryKey: ["external-tasks", "infinite"] },
        (existing: { pages: Array<{ tasks: ExternalTask[] }> } | undefined) => {
          if (!existing) return existing;
          return {
            ...existing,
            pages: existing.pages.map((page) => ({
              ...page,
              tasks: page.tasks.map((item) =>
                item.id === taskId ? merged : item
              ),
            })),
          };
        }
      );
    },
  });
}

export function shouldAutoSyncExternalTasks(input: {
  enabled: boolean;
  inProgress: boolean;
  lastSyncedAt: string | null;
  nowMs?: number;
}): boolean {
  if (!input.enabled || input.inProgress) return false;
  return isExternalTaskSyncStale(input.lastSyncedAt, input.nowMs);
}
