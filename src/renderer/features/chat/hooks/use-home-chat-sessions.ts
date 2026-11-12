import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ChatHistoryItem, HomeChatHistoryResponse } from "@shared/types";
import { evictHomeSessionMessages } from "../lib/home-session-message-cache";
import { forgetMacAgentJobAnchors } from "../lib/mac-agent-job";

export const homeChatSessionKeys = {
  all: ["home-chat-sessions"] as const,
  list: () => [...homeChatSessionKeys.all, "list"] as const,
};

/**
 * Home chats and meeting chats in one list, newest-created first. Sorting by
 * creation keeps a chat in place when the user opens or continues it.
 */
export function toChatHistoryItems(
  history: HomeChatHistoryResponse
): ChatHistoryItem[] {
  const items: ChatHistoryItem[] = [
    ...history.sessions.map((session) => ({
      kind: "home" as const,
      id: session.id,
      title: session.title,
      createdAt: session.createdAt ?? session.updatedAt,
    })),
    ...history.meetingChats.map((chat) => ({
      kind: "meeting" as const,
      id: `meeting:${chat.meetingId}`,
      meetingId: chat.meetingId,
      title: chat.title,
      createdAt: chat.createdAt,
    })),
  ];
  return items.sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );
}

export function useHomeChatSessions(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: homeChatSessionKeys.list(),
    queryFn: (): Promise<HomeChatHistoryResponse> =>
      window.collabute.chat.listHomeSessions(),
    select: toChatHistoryItems,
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

function useUpdateHistoryCache() {
  const queryClient = useQueryClient();
  return useCallback(
    (update: (history: HomeChatHistoryResponse) => HomeChatHistoryResponse) => {
      queryClient.setQueryData<HomeChatHistoryResponse>(
        homeChatSessionKeys.list(),
        (history) => (history ? update(history) : history)
      );
    },
    [queryClient]
  );
}

/** Delete a chat everywhere: the server forgets it and the sidebar drops it. */
export function useDeleteChatHistoryItem() {
  const queryClient = useQueryClient();
  const updateHistory = useUpdateHistoryCache();

  return useMutation({
    mutationFn: (item: ChatHistoryItem) =>
      item.kind === "meeting"
        ? window.collabute.chat.deleteMeetingChat(item.meetingId)
        : window.collabute.chat.deleteHomeSession(item.id),
    onSuccess: (_, item) => {
      if (item.kind === "home") {
        evictHomeSessionMessages(item.id);
        forgetMacAgentJobAnchors(item.id);
      }
      updateHistory((history) => ({
        sessions: history.sessions.filter(
          (session) => item.kind !== "home" || session.id !== item.id
        ),
        meetingChats: history.meetingChats.filter(
          (chat) => item.kind !== "meeting" || chat.meetingId !== item.meetingId
        ),
      }));
      void queryClient.invalidateQueries({ queryKey: homeChatSessionKeys.all });
    },
  });
}

export function useRenameHomeChatSession() {
  const queryClient = useQueryClient();
  const updateHistory = useUpdateHistoryCache();

  return useMutation({
    mutationFn: ({ sessionId, title }: { sessionId: string; title: string }) =>
      window.collabute.chat.renameHomeSession(sessionId, title),
    onSuccess: (_, { sessionId, title }) => {
      updateHistory((history) => ({
        ...history,
        sessions: history.sessions.map((session) =>
          session.id === sessionId ? { ...session, title } : session
        ),
      }));
      void queryClient.invalidateQueries({ queryKey: homeChatSessionKeys.all });
    },
  });
}
