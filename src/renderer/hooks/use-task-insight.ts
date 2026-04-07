import { useQuery } from "@tanstack/react-query";
import type { TaskAIInsightResponse } from "../../shared/types";

interface UseTaskInsightOptions {
  taskId: string;
  providerType: string | null;
  enabled?: boolean;
}

export function useTaskInsight({
  taskId,
  providerType,
  enabled = true,
}: UseTaskInsightOptions) {
  return useQuery<TaskAIInsightResponse>({
    queryKey: ["task-insight", taskId, providerType],
    queryFn: async () => {
      if (!providerType) {
        throw new Error("No task provider connected");
      }
      return window.collabute.taskChat.getInsight(taskId, providerType);
    },
    enabled: enabled && !!taskId && !!providerType,
    staleTime: 2 * 60 * 1000, // 2 minutes
    retry: 1,
    refetchOnWindowFocus: false,
  });
}
