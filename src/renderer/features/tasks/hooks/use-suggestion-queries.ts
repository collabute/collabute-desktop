import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  TaskSuggestion,
  TaskProviderType,
  SuggestionStatus,
  SuggestionApproveResponse,
  SuggestionModifyResponse,
  SuggestionModifications,
} from "@shared/types";
import type { QueryClient } from "@tanstack/react-query";
import { inboxKeys } from "@renderer/features/inbox/hooks/use-inbox-queries";
import { externalTaskKeys } from "@renderer/features/tasks/hooks/use-external-task-queries";
import { meetingTrailKeys } from "@renderer/features/meetings/hooks/use-meeting-trail";

// Query keys
export const suggestionKeys = {
  all: ["suggestions"] as const,
  list: (filters?: { status?: SuggestionStatus; meetingId?: string }) =>
    [...suggestionKeys.all, "list", filters] as const,
  detail: (id: string) => [...suggestionKeys.all, "detail", id] as const,
  pendingCount: () => [...suggestionKeys.all, "pending-count"] as const,
  pendingCountsByMeeting: () =>
    [...suggestionKeys.all, "pending-counts-by-meeting"] as const,
};

export function mergeUpdatedSuggestionIntoList(
  existing: TaskSuggestion[] | undefined,
  suggestion: TaskSuggestion
): TaskSuggestion[] | undefined {
  if (!existing) {
    return existing;
  }

  return existing.map((item) =>
    item.id === suggestion.id ? suggestion : item
  );
}

export function applySuggestionUpdateToCache(
  queryClient: QueryClient,
  suggestion: TaskSuggestion
) {
  queryClient.setQueryData<TaskSuggestion | null>(
    suggestionKeys.detail(suggestion.id),
    suggestion
  );

  queryClient.setQueriesData<TaskSuggestion[]>(
    {
      predicate: (query) =>
        Array.isArray(query.queryKey) &&
        query.queryKey[0] === suggestionKeys.all[0] &&
        query.queryKey[1] === "list",
    },
    (existing) => mergeUpdatedSuggestionIntoList(existing, suggestion)
  );
}

/** Fetch suggestions with optional filters */
export function useSuggestions(
  options?: {
    status?: SuggestionStatus;
    meetingId?: string;
  },
  queryOptions?: {
    enabled?: boolean;
  }
) {
  return useQuery({
    queryKey: suggestionKeys.list(options),
    queryFn: () => window.collabute.suggestions.list(options),
    enabled: queryOptions?.enabled ?? true,
    staleTime: 2 * 60 * 1000,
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
    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
    refetchInterval: 60000,
  });
}

/** Get the pending suggestion count for every meeting in one cached query. */
export function usePendingSuggestionCountsByMeeting() {
  const queryClient = useQueryClient();

  useEffect(
    () =>
      window.collabute.suggestions.onCreated(() => {
        void queryClient.invalidateQueries({
          queryKey: suggestionKeys.pendingCountsByMeeting(),
        });
      }),
    [queryClient]
  );

  return useQuery({
    queryKey: suggestionKeys.pendingCountsByMeeting(),
    queryFn: () => window.collabute.suggestions.getPendingCountsByMeeting(),
    staleTime: 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
}

/** Approve a suggestion */
export function useApproveSuggestion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      suggestionId,
      modifications,
      providerType,
    }: {
      suggestionId: string;
      modifications?: SuggestionModifications;
      providerType?: TaskProviderType;
    }): Promise<SuggestionApproveResponse> => {
      void providerType;
      return window.collabute.suggestions.approve(suggestionId, modifications);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: suggestionKeys.all });
      queryClient.invalidateQueries({ queryKey: inboxKeys.all });
      queryClient.invalidateQueries({ queryKey: externalTaskKeys.all });
      // The new ticket is a step on its meeting's trail.
      queryClient.invalidateQueries({ queryKey: meetingTrailKeys.all });
    },
  });
}

/** Reject a suggestion */
export function useRejectSuggestion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      suggestionId: string
    ): Promise<{ success: boolean; error?: string }> => {
      const result = await window.collabute.suggestions.reject(suggestionId);
      if (!result.success) {
        throw new Error(result.error || "Failed to reject suggestion");
      }

      return result;
    },
    onMutate: async (suggestionId) => {
      await queryClient.cancelQueries({ queryKey: suggestionKeys.all });

      const previousSuggestions = queryClient.getQueriesData<TaskSuggestion[]>({
        predicate: (query) =>
          Array.isArray(query.queryKey) &&
          query.queryKey[0] === suggestionKeys.all[0] &&
          query.queryKey[1] === "list",
      });
      const previousPendingCount = queryClient.getQueryData<number>(
        suggestionKeys.pendingCount()
      );

      queryClient.setQueriesData<TaskSuggestion[]>(
        {
          predicate: (query) =>
            Array.isArray(query.queryKey) &&
            query.queryKey[0] === suggestionKeys.all[0] &&
            query.queryKey[1] === "list",
        },
        (currentSuggestions) =>
          currentSuggestions?.filter(
            (suggestion) => suggestion.id !== suggestionId
          )
      );
      queryClient.setQueryData<number>(suggestionKeys.pendingCount(), (count) =>
        typeof count === "number" ? Math.max(0, count - 1) : count
      );

      return { previousSuggestions, previousPendingCount };
    },
    onError: (_, __, context) => {
      context?.previousSuggestions.forEach(([queryKey, suggestions]) => {
        queryClient.setQueryData(queryKey, suggestions);
      });

      if (typeof context?.previousPendingCount === "number") {
        queryClient.setQueryData(
          suggestionKeys.pendingCount(),
          context.previousPendingCount
        );
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: suggestionKeys.all });
      queryClient.invalidateQueries({ queryKey: inboxKeys.all });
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
      await queryClient.cancelQueries({ queryKey: suggestionKeys.all });

      const previousSuggestions = queryClient.getQueryData<TaskSuggestion[]>(
        suggestionKeys.list({ status: "PENDING" })
      );

      return { previousSuggestions, suggestionId };
    },
    onSuccess: (updatedSuggestion: TaskSuggestion | null, { suggestionId }) => {
      if (updatedSuggestion) {
        queryClient.setQueryData<TaskSuggestion[]>(
          suggestionKeys.list({ status: "PENDING" }),
          (old) =>
            old?.map(
              (suggestion): TaskSuggestion =>
                suggestion.id === suggestionId ? updatedSuggestion : suggestion
            )
        );
      }
    },
    onError: (_, __, context) => {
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

/** Modify a pending suggestion using a natural-language prompt */
export function useModifySuggestion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      suggestionId,
      prompt,
    }: {
      suggestionId: string;
      prompt: string;
    }): Promise<SuggestionModifyResponse> =>
      window.collabute.suggestions.modify(suggestionId, prompt),
    onSuccess: (result: SuggestionModifyResponse) => {
      if (!result.success || !result.suggestion || result.clarification) {
        return;
      }

      applySuggestionUpdateToCache(queryClient, result.suggestion);
      queryClient.invalidateQueries({ queryKey: suggestionKeys.all });
      queryClient.invalidateQueries({ queryKey: inboxKeys.all });
    },
  });
}
