import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { meetingKeys } from "@renderer/hooks/query-keys";
import { buildRetrievalConfig } from "@shared/retrieval-contract";
import type { ChatStreamEvent } from "@shared/types";
import { keepsLocalHistory } from "./notes-chat-history";
import { useMeetingMessages, type MeetingMessage } from "./use-meeting-queries";

export interface NotesChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
  error?: string;
}

interface NotesChatSession {
  meetingId: string;
  sessionId: string;
  assistantId: string;
}

function seededMessages(apiMessages: MeetingMessage[]): NotesChatMessage[] {
  return apiMessages.map((message, index) => ({
    id: `saved-${message.createdAt}-${index}`,
    role: message.role,
    content: message.content,
  }));
}

export function useMeetingNotesChat(meetingId: string) {
  const queryClient = useQueryClient();
  const { data: apiMessages = [] } = useMeetingMessages(meetingId);
  const [overrides, setOverrides] = useState<
    Record<string, NotesChatMessage[]>
  >({});
  const [loadingMeetingId, setLoadingMeetingId] = useState<string | null>(null);
  const sessionsRef = useRef<Map<string, NotesChatSession>>(new Map());
  const meetingIdRef = useRef(meetingId);
  const messagesRef = useRef<NotesChatMessage[]>([]);
  meetingIdRef.current = meetingId;

  const seeded = seededMessages(apiMessages);
  const local = overrides[meetingId];
  const messages =
    local && keepsLocalHistory(local, apiMessages) ? local : seeded;
  messagesRef.current = messages;

  useEffect(() => {
    const localHistory = overrides[meetingId];
    if (!localHistory || keepsLocalHistory(localHistory, apiMessages)) return;

    setOverrides((current) => {
      if (!current[meetingId]) return current;
      const next = { ...current };
      delete next[meetingId];
      return next;
    });
  }, [apiMessages, meetingId, overrides]);

  const applyToSession = useCallback(
    (
      session: NotesChatSession,
      change: (message: NotesChatMessage) => NotesChatMessage
    ) => {
      setOverrides((current) => {
        const base =
          current[session.meetingId] ??
          (meetingIdRef.current === session.meetingId
            ? messagesRef.current
            : undefined);
        if (!base) return current;

        const nextList = base.map((message) =>
          message.id === session.assistantId ? change(message) : message
        );
        if (meetingIdRef.current === session.meetingId) {
          messagesRef.current = nextList;
        }
        return { ...current, [session.meetingId]: nextList };
      });
    },
    []
  );

  useEffect(() => {
    const chat = window.collabute?.chat;
    if (!chat) return;

    return chat.onStream((event: ChatStreamEvent) => {
      if (!event.sessionId) return;
      const session = sessionsRef.current.get(event.sessionId);
      if (!session) return;

      if (event.type === "chunk" && event.content) {
        const content = event.content;
        applyToSession(session, (message) => ({
          ...message,
          content: `${message.content}${content}`,
        }));
        return;
      }

      if (event.type === "done") {
        applyToSession(session, (message) => ({
          ...message,
          isStreaming: false,
        }));
        sessionsRef.current.delete(session.sessionId);
        setLoadingMeetingId((current) =>
          current === session.meetingId ? null : current
        );
        void queryClient.invalidateQueries({
          queryKey: meetingKeys.messages(session.meetingId),
          refetchType: "all",
        });
        return;
      }

      if (event.type === "error") {
        applyToSession(session, (message) => ({
          ...message,
          isStreaming: false,
          error: event.error ?? "The reply stopped.",
        }));
        sessionsRef.current.delete(session.sessionId);
        setLoadingMeetingId((current) =>
          current === session.meetingId ? null : current
        );
      }
    });
  }, [applyToSession, queryClient]);

  const isLoading = loadingMeetingId === meetingId;

  const send = useCallback(
    async (message: string) => {
      const text = message.trim();
      if (!text || loadingMeetingId === meetingId) return;

      const chat = window.collabute?.chat;
      if (!chat) return;

      const base = messagesRef.current;
      const history = base
        .filter((item) => !item.isStreaming && item.content.trim().length > 0)
        .slice(-20)
        .map((item) => ({ role: item.role, content: item.content }));
      const sessionId = crypto.randomUUID();
      const assistantId = `assistant-${sessionId}`;
      const session: NotesChatSession = { meetingId, sessionId, assistantId };
      const next: NotesChatMessage[] = [
        ...base.filter((item) => !item.isStreaming),
        { id: `user-${sessionId}`, role: "user", content: text },
        {
          id: assistantId,
          role: "assistant",
          content: "",
          isStreaming: true,
        },
      ];
      sessionsRef.current.set(sessionId, session);
      messagesRef.current = next;
      setLoadingMeetingId(meetingId);
      setOverrides((current) => ({ ...current, [meetingId]: next }));

      const result = await chat.sendMessage(
        {
          message: text,
          meetingId,
          history,
          retrieval: buildRetrievalConfig(text, "meeting", { meetingId }),
        },
        sessionId
      );

      if (!result.success) {
        sessionsRef.current.delete(sessionId);
        setOverrides((current) => {
          const baseList = current[meetingId] ?? next;
          const failed = baseList.map((item) =>
            item.id === assistantId
              ? {
                  ...item,
                  isStreaming: false,
                  error: result.error ?? "Could not send.",
                }
              : item
          );
          if (meetingIdRef.current === meetingId) {
            messagesRef.current = failed;
          }
          return { ...current, [meetingId]: failed };
        });
        setLoadingMeetingId((current) =>
          current === meetingId ? null : current
        );
      }
    },
    [loadingMeetingId, meetingId]
  );

  const stop = useCallback(() => {
    const visibleMeetingId = meetingIdRef.current;
    for (const session of sessionsRef.current.values()) {
      if (session.meetingId !== visibleMeetingId) continue;
      void window.collabute?.chat?.cancel(session.sessionId);
      sessionsRef.current.delete(session.sessionId);
    }

    setOverrides((current) => {
      const base = current[visibleMeetingId];
      if (!base) return current;
      const nextList = base.map((message) =>
        message.isStreaming ? { ...message, isStreaming: false } : message
      );
      messagesRef.current = nextList;
      return { ...current, [visibleMeetingId]: nextList };
    });
    setLoadingMeetingId((current) =>
      current === visibleMeetingId ? null : current
    );
  }, []);

  return { messages, isLoading, send, stop };
}
