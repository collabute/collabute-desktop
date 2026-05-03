import { useMutation, useQuery } from "@tanstack/react-query";
import type {
  TaskSuggestion,
  TaskProviderType,
  SuggestionStatus,
  SuggestionApproveResponse,
  SuggestionModifyResponse,
  SuggestionModifications,
} from "../../shared/types";
import type { QueryClient } from "@tanstack/react-query";

const TASK_SUGGESTIONS_DISABLED_MESSAGE =
  "Task suggestions are no longer available.";

// Query keys
export const suggestionKeys = {
  all: ["suggestions"] as const,
  list: (filters?: { status?: SuggestionStatus; meetingId?: string }) =>
    [...suggestionKeys.all, "list", filters] as const,
  detail: (id: string) => [...suggestionKeys.all, "detail", id] as const,
  pendingCount: () => [...suggestionKeys.all, "pending-count"] as const,
};

export function mergeUpdatedSuggestionIntoList(
  existing: TaskSuggestion[] | undefined,
  suggestion: TaskSuggestion
): TaskSuggestion[] | undefined {
  if (!existing) {
    return existing;
  }

  return existing.map((item) => (item.id === suggestion.id ? suggestion : item));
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
  void queryOptions;
  return useQuery({
    queryKey: suggestionKeys.list(options),
    queryFn: async () => [] as TaskSuggestion[],
    enabled: false,
    initialData: [] as TaskSuggestion[],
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
    queryFn: async () => null as TaskSuggestion | null,
    enabled: false,
    initialData: null as TaskSuggestion | null,
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
  });
}

/** Get pending suggestion count */
export function usePendingSuggestionCount() {
  return useQuery({
    queryKey: suggestionKeys.pendingCount(),
    queryFn: async () => 0,
    enabled: false,
    initialData: 0,
    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
  });
}

/** Approve a suggestion */
export function useApproveSuggestion() {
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
      void suggestionId;
      void modifications;
      void providerType;
      return Promise.resolve({
        result: {
          success: false,
          error: TASK_SUGGESTIONS_DISABLED_MESSAGE,
        },
      });
    },
  });
}

/** Reject a suggestion */
export function useRejectSuggestion() {
  return useMutation({
    mutationFn: async (
      suggestionId: string
    ): Promise<{ success: boolean; error?: string }> => {
      void suggestionId;
      return { success: true };
    },
  });
}

/** Transform a CREATE_TASK suggestion to UPDATE_TASK targeting an existing issue */
export function useTransformSuggestion() {
  return useMutation({
    mutationFn: ({
      suggestionId,
      targetExternalTaskKey,
    }: {
      suggestionId: string;
      targetExternalTaskKey: string;
    }) => {
      void suggestionId;
      void targetExternalTaskKey;
      return Promise.resolve(null as TaskSuggestion | null);
    },
  });
}

/** Modify a pending suggestion using a natural-language prompt */
export function useModifySuggestion() {
  return useMutation({
    mutationFn: ({
      suggestionId,
      prompt,
    }: {
      suggestionId: string;
      prompt: string;
    }): Promise<SuggestionModifyResponse> => {
      void suggestionId;
      void prompt;
      return Promise.resolve({
        success: false,
        error: TASK_SUGGESTIONS_DISABLED_MESSAGE,
      });
    },
  });
}
