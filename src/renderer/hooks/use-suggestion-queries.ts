import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { TaskSuggestion, SuggestionStatus } from "../../shared/types";
import { inboxKeys } from "./use-inbox-queries";

// Query keys
export const suggestionKeys = {
  all: ["suggestions"] as const,
  list: (filters?: { status?: SuggestionStatus; meetingId?: string }) =>
    [...suggestionKeys.all, "list", filters] as const,
  detail: (id: string) => [...suggestionKeys.all, "detail", id] as const,
  pendingCount: () => [...suggestionKeys.all, "pending-count"] as const,
};

/** Fetch suggestions with optional filters */
export function useSuggestions(options?: {
  status?: SuggestionStatus;
  meetingId?: string;
}) {
  return useQuery({
    queryKey: suggestionKeys.list(options),
    queryFn: () => window.collabute.suggestions.list(options),
    staleTime: 2 * 60 * 1000, // 2 minutes — only changes after meeting processing
    gcTime: 10 * 60 * 1000,
  });
}

/** Get pending suggestions */
export function usePendingSuggestions() {
  return useSuggestions({ status: "PENDING" });
}

/** Get suggestion by ID */
export function useSuggestion(suggestionId: string) {
  return useQuery({
    queryKey: suggestionKeys.detail(suggestionId),
    queryFn: () => window.collabute.suggestions.get(suggestionId),
    enabled: Boolean(suggestionId),
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
  });
}

/** Get pending suggestion count */
export function usePendingSuggestionCount() {
  return useQuery({
    queryKey: suggestionKeys.pendingCount(),
    queryFn: () => window.collabute.suggestions.getPendingCount(),
    staleTime: 60 * 1000, // 1 minute — badge count, refreshed by refetchInterval
    gcTime: 5 * 60 * 1000,
    refetchInterval: 60000, // Refresh every minute
  });
}

/** Approve a suggestion */
export function useApproveSuggestion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (suggestionId: string) =>
      window.collabute.suggestions.approve(suggestionId),
    onMutate: async (suggestionId) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey: suggestionKeys.all });

      // Snapshot previous value
      const previousSuggestions = queryClient.getQueryData<TaskSuggestion[]>(
        suggestionKeys.list({ status: "PENDING" })
      );
      const previousCount = queryClient.getQueryData<number>(
        suggestionKeys.pendingCount()
      );

      // Optimistic update - mark as approved
      queryClient.setQueryData<TaskSuggestion[]>(
        suggestionKeys.list({ status: "PENDING" }),
        (old) => old?.filter((s) => s.id !== suggestionId)
      );

      // Decrement pending count
      queryClient.setQueryData<number>(
        suggestionKeys.pendingCount(),
        (old) => Math.max(0, (old ?? 0) - 1)
      );

      return { previousSuggestions, previousCount };
    },
    onError: (_, __, context) => {
      // Rollback on error
      if (context?.previousSuggestions) {
        queryClient.setQueryData(
          suggestionKeys.list({ status: "PENDING" }),
          context.previousSuggestions
        );
      }
      if (context?.previousCount !== undefined) {
        queryClient.setQueryData(
          suggestionKeys.pendingCount(),
          context.previousCount
        );
      }
    },
    onSettled: () => {
      // Refetch to ensure consistency
      queryClient.invalidateQueries({ queryKey: suggestionKeys.all });
      // Also refresh inbox as there might be a new notification
      queryClient.invalidateQueries({ queryKey: inboxKeys.all });
    },
  });
}

/** Reject a suggestion */
export function useRejectSuggestion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (suggestionId: string) =>
      window.collabute.suggestions.reject(suggestionId),
    onMutate: async (suggestionId) => {
      await queryClient.cancelQueries({ queryKey: suggestionKeys.all });

      const previousSuggestions = queryClient.getQueryData<TaskSuggestion[]>(
        suggestionKeys.list({ status: "PENDING" })
      );
      const previousCount = queryClient.getQueryData<number>(
        suggestionKeys.pendingCount()
      );

      // Optimistic update - remove from pending
      queryClient.setQueryData<TaskSuggestion[]>(
        suggestionKeys.list({ status: "PENDING" }),
        (old) => old?.filter((s) => s.id !== suggestionId)
      );

      queryClient.setQueryData<number>(
        suggestionKeys.pendingCount(),
        (old) => Math.max(0, (old ?? 0) - 1)
      );

      return { previousSuggestions, previousCount };
    },
    onError: (_, __, context) => {
      if (context?.previousSuggestions) {
        queryClient.setQueryData(
          suggestionKeys.list({ status: "PENDING" }),
          context.previousSuggestions
        );
      }
      if (context?.previousCount !== undefined) {
        queryClient.setQueryData(
          suggestionKeys.pendingCount(),
          context.previousCount
        );
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: suggestionKeys.all });
    },
  });
}

/** Transform a CREATE_TASK suggestion to UPDATE_TASK targeting an existing issue */
export function useTransformSuggestion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      suggestionId,
      targetExternalTaskKey,
    }: {
      suggestionId: string;
      targetExternalTaskKey: string;
    }) =>
      window.collabute.suggestions.transformToUpdate(
        suggestionId,
        targetExternalTaskKey
      ),
    onMutate: async ({ suggestionId }) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey: suggestionKeys.all });

      // Snapshot previous value
      const previousSuggestions = queryClient.getQueryData<TaskSuggestion[]>(
        suggestionKeys.list({ status: "PENDING" })
      );

      return { previousSuggestions, suggestionId };
    },
    onSuccess: (updatedSuggestion: TaskSuggestion | null, { suggestionId }) => {
      // Update the suggestion in the cache with the transformed data
      if (updatedSuggestion) {
        queryClient.setQueryData<TaskSuggestion[]>(
          suggestionKeys.list({ status: "PENDING" }),
          (old) =>
            old?.map((s): TaskSuggestion =>
              s.id === suggestionId ? updatedSuggestion : s
            )
        );
      }
    },
    onError: (_, __, context) => {
      // Rollback on error
      if (context?.previousSuggestions) {
        queryClient.setQueryData(
          suggestionKeys.list({ status: "PENDING" }),
          context.previousSuggestions
        );
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: suggestionKeys.all });
    },
  });
}
