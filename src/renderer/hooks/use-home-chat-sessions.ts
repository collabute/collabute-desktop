import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { HomeChatSessionSummary } from "../../shared/types";

export const homeChatSessionKeys = {
  all: ["home-chat-sessions"] as const,
  list: () => [...homeChatSessionKeys.all, "list"] as const,
};

export function useHomeChatSessions(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: homeChatSessionKeys.list(),
    queryFn: (): Promise<HomeChatSessionSummary[]> =>
      window.collabute.chat.listHomeSessions(),
    staleTime: 30_000,
    enabled: options?.enabled ?? true,
  });
}

export function useInvalidateHomeChatSessions() {
  const queryClient = useQueryClient();

  return useCallback(() => {
    void queryClient.refetchQueries({ queryKey: homeChatSessionKeys.all });
  }, [queryClient]);
}
