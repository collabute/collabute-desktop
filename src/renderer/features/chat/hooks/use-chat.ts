import { useState, useCallback, useEffect, useRef } from "react";
import type {
  ChatMessage,
  Artifact,
  MessagePart,
  AssistantMessagePart,
  ConfirmationState,
} from "@renderer/features/chat/components/types";
import type {
  ChatStreamEvent,
  ChatMessagePart,
  LinearTeamMember,
  TaskProviderType,
} from "@shared/types";
import type { ChatSendOptions } from "@renderer/features/chat/components/integration-mentions";
import { getArtifactType } from "@renderer/features/chat/components/artifacts";
import {
  convertFilesToDataURLs,
  shouldInlineAsText,
  readFileAsText,
} from "@renderer/lib/file-utils";
import {
  buildAttachmentContext,
  buildAttachmentMessage,
} from "@renderer/features/chat/lib/chat-attachments";
import {
  shouldCreateArtifactForTool,
  shouldHideArtifact,
} from "@renderer/features/chat/lib/artifact-filter";
import {
  applyMeetingDateRetrievalOverrides,
  getMeetingQueryEnhancements,
} from "@renderer/features/meetings/lib/meeting-query-hints";
import {
  buildRetrievalConfig,
  isRetrievalContractErrorMessage,
  validateRetrievalConfig,
} from "@shared/retrieval-contract";
import { formatStreamErrorMessage } from "@shared/lib/stream-error";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { CHAT_EVENTS, AI_CHAT_EVENTS } from "@renderer/lib/analytics/events";
import {
  clearConversationContext,
  getConversationContextKey,
  getConversationIdForContext,
  resetConversationContext,
  updateConversationIdFromEvent,
  type ConversationContextMap,
} from "./conversation-context";
import {
  patchArtifactsByPendingId,
  runChatConfirmation,
  type ChatConfirmActionResponse,
} from "@renderer/features/chat/lib/chat-confirmation";
import { normalizeConnectPromptResult } from "@renderer/features/chat/lib/connect-prompt-artifacts";
import {
  buildLinearMemberDirectoryContext,
  shouldAttachLinearMemberContext,
} from "@renderer/features/chat/lib/linear-member-chat-context";
import {
  buildTaskOperationContext,
  shouldAttachTaskOperationContext,
} from "@renderer/features/tasks/lib/task-chat-context";
import { buildChatRequestHistory } from "@renderer/features/chat/lib/chat-history";
import { useLinearStatus } from "@renderer/features/tasks/hooks/use-external-task-queries";
import { useJiraStatus } from "@renderer/features/integrations/hooks/use-jira-queries";
import { useInvalidateHomeChatSessions } from "./use-home-chat-sessions";
import { mergeCompletedToolResultArtifact } from "./use-chat-artifacts";
import { OPENMOJI_RESPONSE_STYLE_HINT } from "@renderer/features/chat/lib/openmoji";
import { buildRequestWithPastedText } from "@renderer/features/chat/lib/pasted-text";

function buildPersistableHomeChatMessages(
  messages: ChatMessage[],
  pendingAssistantText: Record<string, string>,
  activeAssistantId?: string | null
): Array<{ role: "user" | "assistant"; content: string }> {
  return messages
    .map((message) => {
      if (
        message.role === "assistant" &&
        activeAssistantId &&
        message.id === activeAssistantId &&
        pendingAssistantText[message.id]
      ) {
        return {
          ...message,
          content: `${message.content}${pendingAssistantText[message.id]}`,
          isStreaming: false,
        };
      }
      return message;
    })
    .filter(
      (message) =>
        (message.role === "user" || message.role === "assistant") &&
        message.content.trim().length > 0
    )
    .map((message) => ({
      role: message.role as "user" | "assistant",
      content: message.content.trim(),
    }));
}

interface UseChatOptions {
  meetingId: string | null;
  providerType?: TaskProviderType | null;
}

interface UseChatReturn {
  messages: ChatMessage[];
  isLoading: boolean;
  error: string | null;
  sendMessage: (
    question: string,
    attachments?: File[],
    options?: ChatSendOptions
  ) => Promise<void>;
  confirmAction: (
    pendingId: string,
    confirmed: boolean,
    modifications?: Record<string, unknown>
  ) => Promise<{
    success: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }>;
  submitSelection: (
    pendingId: string,
    optionId: string,
    optionLabel?: string
  ) => Promise<void>;
  clearMessages: () => void;
  resetSessionState: () => void;
  loadHomeSession: (sessionId: string) => Promise<void>;
  finalizeHomeChatSession: () => Promise<void>;
  clearError: () => void;
}

function getStreamErrorMessage(error: unknown): string {
  return formatStreamErrorMessage(error);
}

export function useChat({
  meetingId,
  providerType,
}: UseChatOptions): UseChatReturn {
  const STREAM_CHUNK_BATCH_MS = 32;
  const { data: linearStatus } = useLinearStatus();
  const { data: jiraStatus } = useJiraStatus();
  const isLinearConnected = linearStatus?.connected ?? false;
  const isJiraConnected = jiraStatus?.connected ?? false;
  const invalidateHomeChatSessions = useInvalidateHomeChatSessions();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const currentAssistantIdRef = useRef<string | null>(null);
  const currentSessionIdRef = useRef<string | null>(null);
  const conversationIdRef = useRef<string | null>(null);
  const lastConversationIdRef = useRef<string | null>(null);
  const homeActiveSessionIdRef = useRef<string | null>(null);
  const conversationIdByContextRef = useRef<ConversationContextMap>(
    resetConversationContext()
  );
  const linearTeamMembersCacheRef = useRef<{
    members: LinearTeamMember[];
    fetchedAt: number;
  } | null>(null);
  const linearMemberDirectoryFailureRef = useRef<{
    code?: string;
    failedAt: number;
  } | null>(null);
  const currentContextKeyRef = useRef<string>(
    getConversationContextKey(meetingId)
  );
  const activeConversationContextRef = useRef<string | null>(null);
  const hasTrackedStreamingRef = useRef<Set<string>>(new Set());
  const inFlightConfirmationsRef = useRef<
    Map<string, Promise<ChatConfirmActionResponse>>
  >(new Map());
  const pendingAssistantTextRef = useRef<Record<string, string>>({});
  const pendingAssistantTextFlushTimerRef = useRef<number | null>(null);
  const currentResumeContextRef = useRef<{
    message: string;
    options?: ChatSendOptions;
  } | null>(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const updateArtifactByPendingId = useCallback(
    (
      pendingId: string,
      patch: {
        confirmationState: ConfirmationState;
        confirmationResult?: Record<string, unknown>;
        confirmationError?: string;
      }
    ) => {
      setMessages((prev) => patchArtifactsByPendingId(prev, pendingId, patch));
    },
    []
  );

  const appendAssistantPart = useCallback(
    (
      assistantId: string,
      part:
        | AssistantMessagePart
        | ((existing: AssistantMessagePart[]) => AssistantMessagePart[])
    ) => {
      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id !== assistantId) return msg;
          const existing = msg.assistantParts || [];
          const nextParts =
            typeof part === "function" ? part(existing) : [...existing, part];
          return { ...msg, assistantParts: nextParts };
        })
      );
    },
    []
  );

  const upsertTraceStep = useCallback(
    (assistantId: string, step: NonNullable<ChatStreamEvent["step"]>) => {
      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id !== assistantId) return msg;
          const existing = msg.traceSteps || [];
          const index = existing.findIndex(
            (candidate) => candidate.id === step.id
          );
          const nextTraceSteps =
            index === -1
              ? [...existing, step]
              : existing.map((candidate, candidateIndex) =>
                  candidateIndex === index ? step : candidate
                );
          return { ...msg, traceSteps: nextTraceSteps };
        })
      );
    },
    []
  );

  const appendAssistantText = useCallback(
    (assistantId: string, chunk: string) => {
      if (!chunk) return;

      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id !== assistantId) return msg;

          const existing = msg.assistantParts || [];
          const last = existing[existing.length - 1];
          const assistantParts =
            last?.type === "text_chunk"
              ? [
                  ...existing.slice(0, -1),
                  {
                    ...last,
                    text: `${last.text}${chunk}`,
                  },
                ]
              : [
                  ...existing,
                  {
                    id: `part-text-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    type: "text_chunk" as const,
                    text: chunk,
                  },
                ];

          return {
            ...msg,
            content: msg.content + chunk,
            assistantParts,
          };
        })
      );
    },
    []
  );

  const flushPendingAssistantText = useCallback(
    (assistantId?: string | null) => {
      if (pendingAssistantTextFlushTimerRef.current !== null) {
        window.clearTimeout(pendingAssistantTextFlushTimerRef.current);
        pendingAssistantTextFlushTimerRef.current = null;
      }

      const ids = assistantId
        ? [assistantId]
        : Object.keys(pendingAssistantTextRef.current);

      for (const id of ids) {
        const pendingChunk = pendingAssistantTextRef.current[id];
        if (!pendingChunk) continue;
        delete pendingAssistantTextRef.current[id];
        appendAssistantText(id, pendingChunk);
      }
    },
    [appendAssistantText]
  );

  const persistHomeChatSessionToServer = useCallback(
    async (sessionId: string, activeAssistantId?: string | null) => {
      // Snapshot pending text BEFORE flushing: flushPendingAssistantText clears
      // the ref and schedules an async setMessages, so neither messagesRef nor
      // the ref reflects the final chunk(s) yet. Merging the snapshot ensures
      // the persisted session includes the final streamed assistant text.
      const pendingAssistantTextSnapshot = {
        ...pendingAssistantTextRef.current,
      };
      flushPendingAssistantText(activeAssistantId);
      const persistableMessages = buildPersistableHomeChatMessages(
        messagesRef.current,
        pendingAssistantTextSnapshot,
        activeAssistantId
      );

      if (persistableMessages.length === 0) {
        return;
      }

      await window.collabute.chat.syncHomeSession(
        sessionId,
        persistableMessages
      );
      homeActiveSessionIdRef.current = sessionId;
    },
    [flushPendingAssistantText]
  );

  const schedulePendingAssistantTextFlush = useCallback(() => {
    if (pendingAssistantTextFlushTimerRef.current !== null) return;

    pendingAssistantTextFlushTimerRef.current = window.setTimeout(() => {
      pendingAssistantTextFlushTimerRef.current = null;
      flushPendingAssistantText();
    }, STREAM_CHUNK_BATCH_MS);
  }, [flushPendingAssistantText]);

  const withTimeout = useCallback(
    async <T>(
      promise: Promise<T>,
      ms: number,
      errorMessage: string
    ): Promise<T> => {
      let timeoutId: ReturnType<typeof setTimeout> | null = null;
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error(errorMessage)), ms);
      });
      try {
        return await Promise.race([promise, timeoutPromise]);
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    },
    []
  );

  const getLinearMemberDirectoryContext = useCallback(
    async (query: string): Promise<string> => {
      if (!shouldAttachLinearMemberContext(query)) {
        return "";
      }

      const cached = linearTeamMembersCacheRef.current;
      const now = Date.now();
      if (cached && now - cached.fetchedAt < 5 * 60 * 1000) {
        return buildLinearMemberDirectoryContext(cached.members);
      }
      const recentFailure = linearMemberDirectoryFailureRef.current;
      if (
        (recentFailure?.code === "LINEAR_RECONNECT_REQUIRED" ||
          recentFailure?.code === "JIRA_RECONNECT_REQUIRED") &&
        now - recentFailure.failedAt < 5 * 60 * 1000
      ) {
        return "";
      }

      try {
        const preferredProviderType =
          providerType ??
          (isLinearConnected ? "LINEAR" : isJiraConnected ? "JIRA" : undefined);
        const fetchMembers =
          preferredProviderType === "LINEAR"
            ? window.collabute.linear.getTeamMembers()
            : preferredProviderType === "JIRA"
              ? window.collabute.jira.getTeamMembers().then((members) =>
                  members.map((m) => ({
                    id: m.accountId,
                    name: m.displayName,
                    email: m.emailAddress ?? "",
                    displayName: m.displayName,
                    avatarUrl: m.avatarUrls?.["48x48"],
                    active: m.active,
                    externalId: m.accountId,
                  }))
                )
              : Promise.resolve([]);
        const members = await withTimeout(
          fetchMembers,
          2500,
          "Timed out fetching team members"
        );

        if (members.length > 0) {
          linearTeamMembersCacheRef.current = {
            members,
            fetchedAt: now,
          };
        }
        linearMemberDirectoryFailureRef.current = null;

        return buildLinearMemberDirectoryContext(members);
      } catch (fetchError) {
        const errorCode =
          typeof fetchError === "object" &&
          fetchError !== null &&
          "code" in fetchError &&
          typeof (fetchError as { code?: unknown }).code === "string"
            ? ((fetchError as { code?: string }).code ?? undefined)
            : undefined;
        if (
          errorCode === "LINEAR_RECONNECT_REQUIRED" ||
          errorCode === "JIRA_RECONNECT_REQUIRED"
        ) {
          linearMemberDirectoryFailureRef.current = {
            code: errorCode,
            failedAt: now,
          };
        }
        console.warn(
          "[useChat] Skipping Linear member directory context:",
          fetchError
        );
        return "";
      }
    },
    [isJiraConnected, isLinearConnected, providerType, withTimeout]
  );

  /**
   * Synchronous, ~0ms cache-only read of the Linear member directory context.
   *
   * Kept off the critical path so the chat request can leave the renderer
   * immediately (the async {@link getLinearMemberDirectoryContext} can block up
   * to 2.5s on a cold cache). When the cache is warm we still attach the
   * context; on a cold cache we skip it for this turn and warm the cache in the
   * background for the next one.
   */
  const getCachedLinearMemberDirectoryContext = useCallback(
    (query: string): string => {
      if (!shouldAttachLinearMemberContext(query)) {
        return "";
      }

      const cached = linearTeamMembersCacheRef.current;
      if (cached && Date.now() - cached.fetchedAt < 5 * 60 * 1000) {
        return buildLinearMemberDirectoryContext(cached.members);
      }

      return "";
    },
    []
  );

  // Sync conversation context when meetingId changes
  useEffect(() => {
    const contextKey = getConversationContextKey(meetingId);
    currentContextKeyRef.current = contextKey;
    conversationIdRef.current = getConversationIdForContext(
      conversationIdByContextRef.current,
      contextKey
    );
    // Only log on actual meetingId changes, not every render
  }, [flushPendingAssistantText, meetingId]);

  useEffect(() => {
    return () => {
      if (pendingAssistantTextFlushTimerRef.current !== null) {
        window.clearTimeout(pendingAssistantTextFlushTimerRef.current);
      }
    };
  }, []);

  // Helper to handle stream events (shared between QA and Chat)
  const handleStreamEvent = useCallback(
    (event: ChatStreamEvent) => {
      // Filter by sessionId - only process events for our session
      const currentSessionId = currentSessionIdRef.current;
      if (
        event.sessionId &&
        currentSessionId &&
        event.sessionId !== currentSessionId
      ) {
        // Event is for a different session, ignore silently
        return;
      }

      if (event.type === "conversation_id") {
        const contextKey =
          activeConversationContextRef.current ?? currentContextKeyRef.current;
        const updated = updateConversationIdFromEvent(
          conversationIdByContextRef.current,
          contextKey,
          event.conversationId
        );

        if (updated !== conversationIdByContextRef.current) {
          conversationIdByContextRef.current = updated;
          if (contextKey === currentContextKeyRef.current) {
            conversationIdRef.current = getConversationIdForContext(
              updated,
              contextKey
            );
          }
        }
        lastConversationIdRef.current = event.conversationId ?? null;
        if (!meetingId && event.conversationId) {
          homeActiveSessionIdRef.current = event.conversationId;
        }
        return;
      }

      if (event.type === "done") {
        const contextKey =
          activeConversationContextRef.current ?? currentContextKeyRef.current;
        const doneConversationId =
          typeof event.content === "string" && event.content.startsWith("conv_")
            ? event.content
            : undefined;
        const updated = updateConversationIdFromEvent(
          conversationIdByContextRef.current,
          contextKey,
          doneConversationId
        );

        if (updated !== conversationIdByContextRef.current) {
          conversationIdByContextRef.current = updated;
          if (contextKey === currentContextKeyRef.current) {
            conversationIdRef.current = getConversationIdForContext(
              updated,
              contextKey
            );
          }
        }
        if (doneConversationId) {
          lastConversationIdRef.current = doneConversationId;
          if (!meetingId) {
            homeActiveSessionIdRef.current = doneConversationId;
          }
        }

        const assistantId = currentAssistantIdRef.current;
        if (assistantId) {
          flushPendingAssistantText(assistantId);
          setMessages((prev) => {
            const assistantMsg = prev.find((m) => m.id === assistantId);
            trackEvent(AI_CHAT_EVENTS.RESPONSE_COMPLETED, {
              meetingId: meetingId ?? undefined,
              contextType: meetingId ? "meeting" : "home",
              responseLength: assistantMsg?.content?.length ?? 0,
            });
            hasTrackedStreamingRef.current.delete(assistantId);
            return prev.map((msg) =>
              msg.id === assistantId ? { ...msg, isStreaming: false } : msg
            );
          });
        }

        setIsLoading(false);
        currentAssistantIdRef.current = null;
        currentSessionIdRef.current = null;
        activeConversationContextRef.current = null;
        if (!meetingId) {
          const sessionId =
            doneConversationId ??
            homeActiveSessionIdRef.current ??
            getConversationIdForContext(
              conversationIdByContextRef.current,
              getConversationContextKey(null)
            ) ??
            lastConversationIdRef.current;

          if (sessionId) {
            void persistHomeChatSessionToServer(sessionId, assistantId)
              .then(() => {
                invalidateHomeChatSessions();
              })
              .catch((syncError) => {
                console.warn(
                  "[useChat] Failed to persist home chat session:",
                  syncError
                );
                invalidateHomeChatSessions();
              });
          } else {
            invalidateHomeChatSessions();
          }
        }
        return;
      }

      if (event.type === "error") {
        const errorMessage = getStreamErrorMessage(event.error);
        console.error("[useChat] Stream error:", errorMessage);
        trackEvent(AI_CHAT_EVENTS.RESPONSE_FAILED, {
          meetingId: meetingId ?? undefined,
          contextType: meetingId ? "meeting" : "home",
          errorType: "stream_error",
          errorMessage,
        });

        const assistantId = currentAssistantIdRef.current;
        if (assistantId) {
          flushPendingAssistantText(assistantId);
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId
                ? {
                    ...msg,
                    isStreaming: false,
                    error: errorMessage,
                    // Tools that never got a result would otherwise sit in
                    // "loading" forever (invisible card + stuck status line).
                    artifacts: msg.artifacts?.filter(
                      (artifact) => artifact.status !== "loading"
                    ),
                  }
                : msg
            )
          );
        }

        setError(errorMessage);
        setIsLoading(false);
        currentAssistantIdRef.current = null;
        currentSessionIdRef.current = null;
        activeConversationContextRef.current = null;
        return;
      }

      const assistantId = currentAssistantIdRef.current;
      if (!assistantId) {
        // No active request from this hook, ignore
        return;
      }

      switch (event.type) {
        case "step":
          if (event.step) {
            upsertTraceStep(assistantId, event.step);
          }
          break;

        case "tool_call":
          flushPendingAssistantText(assistantId);
          // Add loading artifact to current assistant message
          if (event.toolCall) {
            const toolCall = event.toolCall;
            if (shouldCreateArtifactForTool(toolCall.name)) {
              const newArtifact: Artifact = {
                id: toolCall.id,
                type: getArtifactType(toolCall.name),
                status: "loading",
                toolName: toolCall.name,
              };

              setMessages((prev) =>
                prev.map((msg) => {
                  if (msg.id !== assistantId) return msg;
                  // A replayed tool_call event must not duplicate the artifact.
                  if (msg.artifacts?.some((a) => a.id === toolCall.id)) {
                    return msg;
                  }
                  return {
                    ...msg,
                    artifacts: [...(msg.artifacts || []), newArtifact],
                  };
                })
              );
            }
            appendAssistantPart(assistantId, (existing) => {
              const hasToolCall = existing.some(
                (part) =>
                  part.type === "tool_call" && part.toolCallId === toolCall.id
              );
              if (hasToolCall) return existing;
              return [
                ...existing,
                {
                  id: `part-tool-call-${toolCall.id}`,
                  type: "tool_call",
                  toolCallId: toolCall.id,
                  toolName: toolCall.name,
                },
              ];
            });
          }
          break;

        case "tool_result":
          flushPendingAssistantText(assistantId);
          // Update artifact with result data
          if (event.toolResult) {
            const toolResult = event.toolResult;
            setMessages((prev) => {
              // Find existing artifact to get toolName for filtering
              const assistantMessage = prev.find((m) => m.id === assistantId);
              const existingArtifact = assistantMessage?.artifacts?.find(
                (a) => a.id === toolResult.id
              );

              if (!existingArtifact) {
                // Artifact not found, skip
                return prev;
              }

              const result = toolResult.result;
              const normalizedResult = normalizeConnectPromptResult(result, {
                toolName: existingArtifact.toolName,
                resume: currentResumeContextRef.current
                  ? {
                      message: currentResumeContextRef.current.message,
                      providerContext:
                        currentResumeContextRef.current.options
                          ?.providerContext,
                    }
                  : undefined,
              });
              const defaultExpanded =
                typeof normalizedResult === "object" &&
                normalizedResult !== null &&
                "openByDefault" in normalizedResult &&
                (normalizedResult as { openByDefault?: boolean })
                  .openByDefault === true;
              const shouldHide = shouldHideArtifact(
                existingArtifact.toolName,
                normalizedResult
              );

              if (shouldHide) {
                // Remove artifact instead of updating it
                return prev.map((msg) =>
                  msg.id === assistantId
                    ? {
                        ...msg,
                        artifacts: msg.artifacts?.filter(
                          (a) => a.id !== event.toolResult!.id
                        ),
                      }
                    : msg
                );
              }

              return prev.map((msg) =>
                msg.id === assistantId
                  ? {
                      ...msg,
                      artifacts: mergeCompletedToolResultArtifact({
                        artifacts: msg.artifacts,
                        toolResultId: toolResult.id,
                        normalizedResult,
                        defaultExpanded,
                      }),
                    }
                  : msg
              );
            });
            appendAssistantPart(assistantId, (existing) => {
              const matchingCall = existing.find(
                (
                  part
                ): part is Extract<
                  AssistantMessagePart,
                  { type: "tool_call" }
                > =>
                  part.type === "tool_call" && part.toolCallId === toolResult.id
              );
              const hasToolResult = existing.some(
                (part) =>
                  part.type === "tool_result" &&
                  part.toolCallId === toolResult.id
              );
              if (hasToolResult) return existing;
              return [
                ...existing,
                {
                  id: `part-tool-result-${toolResult.id}`,
                  type: "tool_result",
                  toolCallId: toolResult.id,
                  toolName: matchingCall?.toolName ?? "unknown",
                },
              ];
            });
          }
          break;

        case "chunk":
          if (typeof event.content === "string" && event.content) {
            // Track streaming response (only once per message)
            if (!hasTrackedStreamingRef.current.has(assistantId)) {
              hasTrackedStreamingRef.current.add(assistantId);
              trackEvent(AI_CHAT_EVENTS.RESPONSE_STREAMING, {
                meetingId: meetingId ?? undefined,
                contextType: meetingId ? "meeting" : "home",
              });
            }
            pendingAssistantTextRef.current[assistantId] = `${
              pendingAssistantTextRef.current[assistantId] ?? ""
            }${event.content}`;
            schedulePendingAssistantTextFlush();
          } else if (event.content != null) {
            console.warn("[useChat] Ignoring non-string chunk content:", event);
          }
          break;

        case "retrieval_summary":
          flushPendingAssistantText(assistantId);
          if (event.retrievalSummary) {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantId
                  ? { ...msg, retrievalSummary: event.retrievalSummary }
                  : msg
              )
            );
            appendAssistantPart(assistantId, (existing) => {
              if (existing.some((p) => p.type === "retrieval_summary"))
                return existing;
              return [
                ...existing,
                {
                  id: `part-retrieval-${Date.now()}`,
                  type: "retrieval_summary",
                },
              ];
            });
          }
          break;
      }
    },
    [
      appendAssistantPart,
      flushPendingAssistantText,
      invalidateHomeChatSessions,
      meetingId,
      persistHomeChatSessionToServer,
      schedulePendingAssistantTextFlush,
      upsertTraceStep,
    ]
  );

  // Subscribe to chat stream events (includes tool_call/tool_result)
  useEffect(() => {
    const unsubscribe = window.collabute.chat.onStream(handleStreamEvent);
    return () => unsubscribe();
  }, [handleStreamEvent]);

  const sendMessage = useCallback(
    async (
      question: string,
      attachments?: File[],
      options?: ChatSendOptions
    ) => {
      if (isLoading) {
        console.warn("[useChat] Cannot send message: already loading");
        return;
      }

      const trimmedQuestion = question.trim();
      if (!trimmedQuestion && (!attachments || attachments.length === 0)) {
        console.warn(
          "[useChat] Cannot send message: question is empty and no attachments"
        );
        return;
      }

      setError(null);

      // Separate text files (.md, .txt) from binary files (images, PDFs)
      // Claude API doesn't support text files as attachments — inline them instead
      const textFiles: File[] = [];
      const binaryFiles: File[] = [];

      if (attachments && attachments.length > 0) {
        for (const file of attachments) {
          if (shouldInlineAsText(file)) {
            textFiles.push(file);
          } else {
            binaryFiles.push(file);
          }
        }
      }

      const textFileContents: Array<{ name: string; content: string }> = [];
      if (textFiles.length > 0) {
        const readResults = await Promise.allSettled(
          textFiles.map(async (file) => {
            const content = await readFileAsText(file);
            return { name: file.name, content };
          })
        );
        for (const result of readResults) {
          if (result.status === "fulfilled") {
            textFileContents.push(result.value);
          } else {
            console.error("[useChat] Failed to read text file:", result.reason);
          }
        }
      }

      const attachmentContext = buildAttachmentContext(textFileContents);
      const messageForApi = buildAttachmentMessage(
        trimmedQuestion,
        attachmentContext,
        2000
      );
      const meetingQueryEnhancements =
        getMeetingQueryEnhancements(trimmedQuestion);
      const meetingHistoryHint = meetingQueryEnhancements.hint;
      const assistantHint = options?.assistantHint?.trim();
      const augmentedMessageForApi = [
        messageForApi,
        meetingHistoryHint
          ? `[assistant_hint]\n${meetingHistoryHint}\n[/assistant_hint]`
          : "",
        assistantHint
          ? `[assistant_hint]\n${assistantHint}\n[/assistant_hint]`
          : "",
        `[assistant_hint]\n${OPENMOJI_RESPONSE_STYLE_HINT}\n[/assistant_hint]`,
      ]
        .filter(Boolean)
        .join("\n\n");

      // Convert binary files to data URLs for API, text files to data URLs for UI display only
      const [fileParts, textFileParts] = await Promise.all([
        convertFilesToDataURLs(binaryFiles),
        convertFilesToDataURLs(textFiles),
      ]);

      // Build message parts array for UI display (file parts only)
      const messageParts: MessagePart[] = [];
      messageParts.push(...textFileParts);
      messageParts.push(...fileParts);

      // Add user message with parts array
      // Display original question (without inlined file content) for cleaner UI
      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content: trimmedQuestion, // Display text (without inlined files)
        parts: messageParts.length > 0 ? messageParts : undefined,
        integrationMentions: options?.integrationMentions,
        timestamp: Date.now(),
      };

      // Add placeholder assistant message with empty artifacts array
      const assistantTraceId = crypto.randomUUID();
      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        traceId: assistantTraceId,
        role: "assistant",
        content: "",
        timestamp: Date.now(),
        isStreaming: true,
        artifacts: [],
        assistantParts: [],
        traceSteps: [],
      };

      currentAssistantIdRef.current = assistantMessage.id;
      currentSessionIdRef.current = crypto.randomUUID();
      currentResumeContextRef.current = {
        message: trimmedQuestion,
        options,
      };
      setMessages((prev) => [...prev, userMessage, assistantMessage]);
      setIsLoading(true);

      const sessionId = currentSessionIdRef.current;
      const visibleMessages = messagesRef.current;
      const contextKey = getConversationContextKey(meetingId);
      const contextConversationId = getConversationIdForContext(
        conversationIdByContextRef.current,
        contextKey
      );
      const visibleThreadConversationId =
        visibleMessages.length > 0 ? lastConversationIdRef.current : null;
      const conversationId =
        contextConversationId ?? visibleThreadConversationId;
      if (conversationId && !contextConversationId) {
        conversationIdByContextRef.current = {
          ...conversationIdByContextRef.current,
          [contextKey]: conversationId,
        };
      }
      conversationIdRef.current = conversationId;
      activeConversationContextRef.current = contextKey;

      // Track message sent
      trackEvent(CHAT_EVENTS.MESSAGE_SENT, {
        meetingId: meetingId ?? undefined,
        contextType: meetingId ? "meeting" : "home",
        hasAttachments: (attachments?.length ?? 0) > 0,
        attachmentCount: attachments?.length ?? 0,
        mentionedIntegrations:
          options?.providerContext?.mentionedIntegrations?.join(","),
      });
      trackEvent(AI_CHAT_EVENTS.QUERY_ASKED, {
        meetingId: meetingId ?? undefined,
        contextType: meetingId ? "meeting" : "home",
        queryLength: trimmedQuestion.length,
        mentionedIntegrations:
          options?.providerContext?.mentionedIntegrations?.join(","),
      });

      try {
        // Always use Chat API (with full tools) - meeting view gets meetingId for context
        const requestParts: ChatMessagePart[] = [];
        if (attachmentContext) {
          requestParts.push({ type: "text", text: attachmentContext });
        }

        // Attach member context only when it's already cached (~0ms), so a cold
        // fetch never delays the stream start. Warm the cache in the background
        // for subsequent turns without blocking this request.
        const linearMemberDirectoryContext =
          getCachedLinearMemberDirectoryContext(trimmedQuestion);
        if (linearMemberDirectoryContext) {
          requestParts.push({
            type: "text",
            text: linearMemberDirectoryContext,
          });
        } else {
          void getLinearMemberDirectoryContext(trimmedQuestion);
        }

        if (
          providerType &&
          shouldAttachTaskOperationContext({
            query: trimmedQuestion,
            providerType,
            messages: visibleMessages,
          })
        ) {
          requestParts.push({
            type: "text",
            text: buildTaskOperationContext({
              providerType,
              messages: visibleMessages,
            }),
          });
        }

        const retrievalQuery =
          meetingQueryEnhancements.retrievalQuery ||
          trimmedQuestion ||
          messageForApi;
        const retrievalBase = buildRetrievalConfig(
          retrievalQuery,
          meetingId ? "meeting" : "home",
          {
            meetingId: meetingId ?? undefined,
            overrides: meetingQueryEnhancements.retrievalOverrides,
          }
        );
        const retrieval = applyMeetingDateRetrievalOverrides(
          retrievalBase,
          meetingQueryEnhancements
        );
        const retrievalError = validateRetrievalConfig(retrieval);
        if (retrievalError) {
          throw new Error(retrievalError);
        }

        const structuredRequestContent = buildRequestWithPastedText({
          message: augmentedMessageForApi,
          parts: requestParts,
          pastedTexts: options?.pastedTexts,
        });
        const chatRequest = {
          ...structuredRequestContent,
          conversationId: conversationIdRef.current ?? undefined,
          meetingId: meetingId ?? undefined,
          providerType: providerType ?? undefined,
          providerContext: options?.providerContext,
          history: buildChatRequestHistory(visibleMessages),
          retrieval,
        };

        let result: { success: boolean; error?: string };
        if (fileParts.length > 0 || requestParts.length > 0) {
          result = await window.collabute.chat.sendMessageWithFiles(
            chatRequest,
            fileParts,
            sessionId
          );
        } else {
          result = await window.collabute.chat.sendMessage(
            chatRequest,
            sessionId
          );
        }

        if (!result.success) {
          console.error("[useChat] API returned failure:", result.error);
          const errorMessage = result.error ?? "Failed to get response";
          flushPendingAssistantText(assistantMessage.id);
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessage.id
                ? { ...msg, isStreaming: false, error: errorMessage }
                : msg
            )
          );
          setError(
            isRetrievalContractErrorMessage(errorMessage)
              ? `Retrieval contract validation failed: ${errorMessage}`
              : errorMessage
          );
          setIsLoading(false);
          currentAssistantIdRef.current = null;
          currentSessionIdRef.current = null;
        }
        // Success case is handled by the stream subscription
      } catch (err) {
        console.error("[useChat] API threw exception:", err);
        const errorMessage =
          err instanceof Error ? err.message : "Unknown error";
        const surfacedError = isRetrievalContractErrorMessage(errorMessage)
          ? `Retrieval contract validation failed: ${errorMessage}`
          : errorMessage;
        flushPendingAssistantText(assistantMessage.id);
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMessage.id
              ? { ...msg, isStreaming: false, error: surfacedError }
              : msg
          )
        );
        setError(surfacedError);
        setIsLoading(false);
        currentAssistantIdRef.current = null;
        currentSessionIdRef.current = null;
      }
    },
    [
      flushPendingAssistantText,
      getCachedLinearMemberDirectoryContext,
      getLinearMemberDirectoryContext,
      isLoading,
      meetingId,
      providerType,
    ]
  );

  const clearMessages = useCallback(() => {
    const contextKey = getConversationContextKey(meetingId);
    conversationIdByContextRef.current = clearConversationContext(
      conversationIdByContextRef.current,
      contextKey
    );
    messagesRef.current = [];
    setMessages([]);
    setError(null);
    flushPendingAssistantText();
    currentAssistantIdRef.current = null;
    currentSessionIdRef.current = null;
    conversationIdRef.current = null;
    lastConversationIdRef.current = null;
    if (!meetingId) {
      homeActiveSessionIdRef.current = null;
    }
  }, [meetingId]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const resetSessionState = useCallback(() => {
    messagesRef.current = [];
    setMessages([]);
    setError(null);
    setIsLoading(false);
    flushPendingAssistantText();
    currentAssistantIdRef.current = null;
    currentSessionIdRef.current = null;
    conversationIdRef.current = null;
    lastConversationIdRef.current = null;
    activeConversationContextRef.current = null;
    conversationIdByContextRef.current = resetConversationContext();
    currentContextKeyRef.current = getConversationContextKey(meetingId);
  }, [flushPendingAssistantText, meetingId]);

  const loadHomeSession = useCallback(
    async (sessionId: string) => {
      const result =
        await window.collabute.chat.getHomeSessionMessages(sessionId);
      const loadedMessages: ChatMessage[] = result.messages.map((message) => ({
        id: `${message.role}-${message.id}`,
        role: message.role,
        content: message.content,
        timestamp: new Date(message.createdAt).getTime(),
      }));

      const contextKey = getConversationContextKey(null);
      conversationIdByContextRef.current = {
        ...conversationIdByContextRef.current,
        [contextKey]: sessionId,
      };
      conversationIdRef.current = sessionId;
      lastConversationIdRef.current = sessionId;
      homeActiveSessionIdRef.current = sessionId;
      currentContextKeyRef.current = contextKey;
      activeConversationContextRef.current = contextKey;

      flushPendingAssistantText();
      currentAssistantIdRef.current = null;
      currentSessionIdRef.current = null;
      messagesRef.current = loadedMessages;
      setMessages(loadedMessages);
      setError(null);
      setIsLoading(false);
    },
    [flushPendingAssistantText]
  );

  const finalizeHomeChatSession = useCallback(async () => {
    if (meetingId) {
      return;
    }

    const sessionId =
      homeActiveSessionIdRef.current ??
      getConversationIdForContext(
        conversationIdByContextRef.current,
        getConversationContextKey(null)
      ) ??
      conversationIdRef.current ??
      lastConversationIdRef.current;

    if (!sessionId) {
      return;
    }

    try {
      await persistHomeChatSessionToServer(sessionId);
    } catch (syncError) {
      console.warn(
        "[useChat] Failed to finalize home chat session:",
        syncError
      );
    }
  }, [meetingId, persistHomeChatSessionToServer]);

  const confirmAction = useCallback(
    async (
      pendingId: string,
      confirmed: boolean,
      modifications?: Record<string, unknown>
    ) => {
      return runChatConfirmation({
        pendingId,
        confirmed,
        modifications,
        confirmAction: async (
          targetPendingId,
          nextConfirmed,
          nextModifications
        ) =>
          window.collabute.chat.confirmAction({
            pendingId: targetPendingId,
            confirmed: nextConfirmed,
            modifications: nextModifications,
          }),
        inFlightConfirmations: inFlightConfirmationsRef.current,
        applyPatch: (patch) => updateArtifactByPendingId(pendingId, patch),
      });
    },
    [updateArtifactByPendingId]
  );

  return {
    messages,
    isLoading,
    error,
    sendMessage,
    confirmAction,
    submitSelection: async (
      pendingId: string,
      optionId: string,
      optionLabel?: string
    ) => {
      if (isLoading) return;
      const userSelectionMessage: ChatMessage = {
        id: `user-selection-${Date.now()}`,
        role: "user",
        content: `Selected: ${optionLabel?.trim() || optionId}`,
        timestamp: Date.now(),
      };
      const assistantTraceId = crypto.randomUUID();
      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        traceId: assistantTraceId,
        role: "assistant",
        content: "",
        timestamp: Date.now(),
        isStreaming: true,
        artifacts: [],
        assistantParts: [],
        traceSteps: [],
      };
      currentAssistantIdRef.current = assistantMessage.id;
      currentSessionIdRef.current = crypto.randomUUID();
      setMessages((prev) => [...prev, userSelectionMessage, assistantMessage]);
      setIsLoading(true);
      setError(null);

      const visibleMessages = messagesRef.current;
      const contextKey = getConversationContextKey(meetingId);
      const contextConversationId = getConversationIdForContext(
        conversationIdByContextRef.current,
        contextKey
      );
      const visibleThreadConversationId =
        visibleMessages.length > 0 ? lastConversationIdRef.current : null;
      const conversationId =
        contextConversationId ?? visibleThreadConversationId;
      if (conversationId && !contextConversationId) {
        conversationIdByContextRef.current = {
          ...conversationIdByContextRef.current,
          [contextKey]: conversationId,
        };
      }
      conversationIdRef.current = conversationId;
      activeConversationContextRef.current = contextKey;

      const retrieval = buildRetrievalConfig(
        "continue with selection",
        meetingId ? "meeting" : "home",
        { meetingId: meetingId ?? undefined }
      );
      const request = {
        message: `Selected option: ${optionLabel?.trim() || optionId}`,
        conversationId: conversationIdRef.current ?? undefined,
        meetingId: meetingId ?? undefined,
        history: buildChatRequestHistory(visibleMessages),
        selection: { pendingId, optionId },
        retrieval,
      };
      try {
        const result = await withTimeout(
          window.collabute.chat.sendMessage(
            request,
            currentSessionIdRef.current
          ),
          15000,
          "Selection timed out. Please try again."
        );

        if (!result.success) {
          const errorMessage = result.error ?? "Failed to apply selection";
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessage.id
                ? { ...msg, isStreaming: false, error: errorMessage }
                : msg
            )
          );
          setError(errorMessage);
          setIsLoading(false);
          currentAssistantIdRef.current = null;
          currentSessionIdRef.current = null;
          throw new Error(errorMessage);
        }
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Failed to apply selection";
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMessage.id
              ? { ...msg, isStreaming: false, error: errorMessage }
              : msg
          )
        );
        setError(errorMessage);
        setIsLoading(false);
        currentAssistantIdRef.current = null;
        currentSessionIdRef.current = null;
        throw new Error(errorMessage);
      }
    },
    clearMessages,
    resetSessionState,
    loadHomeSession,
    finalizeHomeChatSession,
    clearError,
  };
}
