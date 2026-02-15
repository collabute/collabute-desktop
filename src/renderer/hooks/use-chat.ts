import { useState, useCallback, useEffect, useRef } from 'react'
import type { ChatMessage, Artifact, MessagePart } from '../components/chat/types'
import type { ChatStreamEvent, ChatMessagePart } from '../../shared/types'
import { getArtifactType } from '../components/chat/artifacts'
import { convertFilesToDataURLs, shouldInlineAsText, readFileAsText } from '../lib/file-utils'
import { buildAttachmentContext, buildAttachmentMessage } from '../lib/chat-attachments'
import { shouldHideArtifact } from '../lib/artifact-filter'
import { trackEvent } from '../lib/analytics/tracker'
import { CHAT_EVENTS, AI_CHAT_EVENTS } from '../lib/analytics/events'
import {
  clearConversationContext,
  getConversationContextKey,
  getConversationIdForContext,
  updateConversationIdFromEvent,
  type ConversationContextMap,
} from './conversation-context'

interface UseChatOptions {
  meetingId: string | null
}

interface UseChatReturn {
  messages: ChatMessage[]
  isLoading: boolean
  error: string | null
  sendMessage: (question: string, attachments?: File[]) => Promise<void>
  clearMessages: () => void
  clearError: () => void
}

export function useChat({ meetingId }: UseChatOptions): UseChatReturn {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const currentAssistantIdRef = useRef<string | null>(null)
  const currentSessionIdRef = useRef<string | null>(null)
  const conversationIdRef = useRef<string | null>(null)
  const conversationIdByContextRef = useRef<ConversationContextMap>({ home: null })
  const currentContextKeyRef = useRef<string>(getConversationContextKey(meetingId))
  const activeConversationContextRef = useRef<string | null>(null)
  const hasTrackedStreamingRef = useRef<Set<string>>(new Set())

  // Sync conversation context when meetingId changes
  useEffect(() => {
    const contextKey = getConversationContextKey(meetingId)
    currentContextKeyRef.current = contextKey
    conversationIdRef.current = getConversationIdForContext(
      conversationIdByContextRef.current,
      contextKey
    )
    // Only log on actual meetingId changes, not every render
    if (process.env.NODE_ENV === 'development') {
      console.log('[useChat] Meeting context changed, conversation context:', {
        meetingId,
        contextKey,
        conversationId: conversationIdRef.current,
      })
    }
  }, [meetingId])

  // Helper to handle stream events (shared between QA and Chat)
  const handleStreamEvent = useCallback((event: ChatStreamEvent) => {
    // Filter by sessionId - only process events for our session
    const currentSessionId = currentSessionIdRef.current
    if (event.sessionId && currentSessionId && event.sessionId !== currentSessionId) {
      // Event is for a different session, ignore silently
      return
    }

    if (event.type === 'done') {
      const contextKey =
        activeConversationContextRef.current ?? currentContextKeyRef.current
      const updated = updateConversationIdFromEvent(
        conversationIdByContextRef.current,
        contextKey,
        event.content
      )

      if (updated !== conversationIdByContextRef.current) {
        conversationIdByContextRef.current = updated
        if (contextKey === currentContextKeyRef.current) {
          conversationIdRef.current = getConversationIdForContext(updated, contextKey)
        }
        if (process.env.NODE_ENV === 'development') {
          console.log('[useChat] Stream completed, conversationId:', event.content)
        }
      } else if (process.env.NODE_ENV === 'development') {
        console.log('[useChat] Stream completed')
      }

      const assistantId = currentAssistantIdRef.current
      if (assistantId) {
        setMessages((prev) => {
          const assistantMsg = prev.find((m) => m.id === assistantId)
          trackEvent(AI_CHAT_EVENTS.RESPONSE_COMPLETED, {
            meetingId: meetingId ?? undefined,
            contextType: meetingId ? "meeting" : "home",
            responseLength: assistantMsg?.content?.length ?? 0,
          })
          hasTrackedStreamingRef.current.delete(assistantId)
          return prev.map((msg) =>
            msg.id === assistantId ? { ...msg, isStreaming: false } : msg
          )
        })
      }

      setIsLoading(false)
      currentAssistantIdRef.current = null
      currentSessionIdRef.current = null
      activeConversationContextRef.current = null
      return
    }

    if (event.type === 'error') {
      console.error('[useChat] Stream error:', event.error)
      trackEvent(AI_CHAT_EVENTS.RESPONSE_FAILED, {
        meetingId: meetingId ?? undefined,
        contextType: meetingId ? "meeting" : "home",
        errorType: "stream_error",
        errorMessage: event.error ?? "Unknown error",
      })

      const assistantId = currentAssistantIdRef.current
      if (assistantId) {
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantId
              ? { ...msg, isStreaming: false, error: event.error }
              : msg
          )
        )
      }

      setError(event.error ?? 'An error occurred')
      setIsLoading(false)
      currentAssistantIdRef.current = null
      currentSessionIdRef.current = null
      activeConversationContextRef.current = null
      return
    }

    const assistantId = currentAssistantIdRef.current
    if (!assistantId) {
      // No active request from this hook, ignore
      return
    }

    switch (event.type) {
      case 'tool_call':
        // Add loading artifact to current assistant message
        if (event.toolCall) {
          console.log('[useChat] Tool call:', event.toolCall.name)
          const newArtifact: Artifact = {
            id: event.toolCall.id,
            type: getArtifactType(event.toolCall.name),
            status: 'loading',
            toolName: event.toolCall.name,
          }

          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId
                ? {
                    ...msg,
                    artifacts: [...(msg.artifacts || []), newArtifact],
                  }
                : msg
            )
          )
        }
        break

      case 'tool_result':
        // Update artifact with result data
        if (event.toolResult) {
          console.log('[useChat] Tool result:', event.toolResult.id)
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
            const defaultExpanded =
              typeof result === 'object' &&
              result !== null &&
              'openByDefault' in result &&
              (result as { openByDefault?: boolean }).openByDefault === true;
            const shouldHide = shouldHideArtifact(existingArtifact.toolName, result);

            if (shouldHide) {
              console.log(
                `[useChat] Hiding artifact for tool ${existingArtifact.toolName} (empty/error result)`
              );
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

            // Update artifact with result data
            return prev.map((msg) =>
              msg.id === assistantId
                ? {
                    ...msg,
                    artifacts: msg.artifacts?.map((a) =>
                      a.id === toolResult.id
                        ? {
                            ...a,
                            status: 'complete' as const,
                            data: toolResult.result,
                            defaultExpanded,
                            type:
                              (toolResult.result?.type as Artifact['type']) || a.type,
                          }
                        : a
                    ),
                  }
                : msg
            );
          });
        }
        break

      case 'chunk':
        if (event.content) {
          // Track streaming response (only once per message)
          if (!hasTrackedStreamingRef.current.has(assistantId)) {
            hasTrackedStreamingRef.current.add(assistantId);
            trackEvent(AI_CHAT_EVENTS.RESPONSE_STREAMING, {
              meetingId: meetingId ?? undefined,
              contextType: meetingId ? "meeting" : "home",
            });
          }
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId
                ? { ...msg, content: msg.content + event.content }
                : msg
            )
          )
        }
        break

    }
  }, [])

  // Subscribe to Q&A stream events (for meeting-specific Q&A)
  useEffect(() => {
    // QAStreamEvent is compatible with ChatStreamEvent for chunk/done/error
    const unsubscribe = window.collabute.qa.onStream(handleStreamEvent as (event: { type: string; content?: string; error?: string }) => void)
    return () => unsubscribe()
  }, [handleStreamEvent])

  // Subscribe to general chat stream events (includes tool_call/tool_result)
  useEffect(() => {
    const unsubscribe = window.collabute.chat.onStream(handleStreamEvent)
    return () => unsubscribe()
  }, [handleStreamEvent])

  const sendMessage = useCallback(
    async (question: string, attachments?: File[]) => {
      console.log('[useChat] sendMessage called', { 
        question: question.substring(0, 50), 
        meetingId, 
        isLoading,
        attachmentCount: attachments?.length ?? 0
      })
      
      if (isLoading) {
        console.warn('[useChat] Cannot send message: already loading')
        return
      }

      const trimmedQuestion = question.trim()
      if (!trimmedQuestion && (!attachments || attachments.length === 0)) {
        console.warn('[useChat] Cannot send message: question is empty and no attachments')
        return
      }

      setError(null)

      // Separate text files (.md, .txt) from binary files (images, PDFs)
      // Claude API doesn't support text files as attachments — inline them instead
      const textFiles: File[] = []
      const binaryFiles: File[] = []
      
      if (attachments && attachments.length > 0) {
        for (const file of attachments) {
          if (shouldInlineAsText(file)) {
            textFiles.push(file)
          } else {
            binaryFiles.push(file)
          }
        }
      }

      const textFileContents: Array<{ name: string; content: string }> = []
      if (textFiles.length > 0) {
        const readResults = await Promise.allSettled(
          textFiles.map(async (file) => {
            const content = await readFileAsText(file)
            return { name: file.name, content }
          })
        )
        for (const result of readResults) {
          if (result.status === 'fulfilled') {
            textFileContents.push(result.value)
          } else {
            console.error('[useChat] Failed to read text file:', result.reason)
          }
        }
      }

      const attachmentContext = buildAttachmentContext(textFileContents)
      const messageForApi = buildAttachmentMessage(
        trimmedQuestion,
        attachmentContext,
        2000
      )

      // Convert binary files to data URLs for API, text files to data URLs for UI display only
      const [fileParts, textFileParts] = await Promise.all([
        convertFilesToDataURLs(binaryFiles),
        convertFilesToDataURLs(textFiles),
      ])
      
      // Build message parts array for UI display (file parts only)
      const messageParts: MessagePart[] = []
      messageParts.push(...textFileParts)
      messageParts.push(...fileParts)

      // Add user message with parts array
      // Display original question (without inlined file content) for cleaner UI
      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: trimmedQuestion, // Display text (without inlined files)
        parts: messageParts.length > 0 ? messageParts : undefined,
        timestamp: Date.now(),
      }

      // Add placeholder assistant message with empty artifacts array
      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
        isStreaming: true,
        artifacts: [],
      }

      currentAssistantIdRef.current = assistantMessage.id
      currentSessionIdRef.current = crypto.randomUUID()
      setMessages((prev) => [...prev, userMessage, assistantMessage])
      setIsLoading(true)

      const sessionId = currentSessionIdRef.current
      const contextKey = getConversationContextKey(meetingId)
      const conversationId = getConversationIdForContext(
        conversationIdByContextRef.current,
        contextKey
      )
      conversationIdRef.current = conversationId
      activeConversationContextRef.current = contextKey

      // Track message sent
      trackEvent(CHAT_EVENTS.MESSAGE_SENT, {
        meetingId: meetingId ?? undefined,
        contextType: meetingId ? "meeting" : "home",
        hasAttachments: (attachments?.length ?? 0) > 0,
        attachmentCount: attachments?.length ?? 0,
      });
      trackEvent(AI_CHAT_EVENTS.QUERY_ASKED, {
        meetingId: meetingId ?? undefined,
        contextType: meetingId ? "meeting" : "home",
        queryLength: trimmedQuestion.length,
      });

      try {
        let result: { success: boolean; error?: string }

        if (meetingId) {
          // Use meeting-specific Q&A API
          // Include inlined text file content so Claude can see it
          console.log('[useChat] Sending question to QA API', { 
            meetingId, 
            question: trimmedQuestion.substring(0, 50),
            hasTextFileContext: attachmentContext.length > 0,
          })
          result = await window.collabute.qa.askQuestion(meetingId, {
            question: trimmedQuestion,
            context: attachmentContext || undefined,
          }, sessionId)
        } else {
          // Use general chat API with conversation history
          // Only binary file parts (images, PDFs) go as attachments
          // Text files (.md, .txt) are sent as text parts
          const requestParts: ChatMessagePart[] | undefined = attachmentContext
            ? [{ type: 'text', text: attachmentContext }]
            : undefined

          if (fileParts.length > 0 || requestParts) {
            console.log('[useChat] Sending message with binary files to Chat API', {
              message: messageForApi.substring(0, 50),
              conversationId: conversationIdRef.current,
              binaryFileCount: fileParts.length,
              textFileCount: textFiles.length,
            })
            result = await window.collabute.chat.sendMessageWithFiles({
              message: messageForApi,
              parts: requestParts,
              conversationId: conversationIdRef.current ?? undefined,
            }, fileParts, sessionId)
          } else {
            console.log('[useChat] Sending message to Chat API', {
              message: messageForApi.substring(0, 50),
              conversationId: conversationIdRef.current,
              textFileCount: textFiles.length,
            })
            result = await window.collabute.chat.sendMessage({
              message: messageForApi,
              parts: requestParts,
              conversationId: conversationIdRef.current ?? undefined,
            }, sessionId)
          }
        }

        console.log('[useChat] API response:', result)

        if (!result.success) {
          console.error('[useChat] API returned failure:', result.error)
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessage.id
                ? { ...msg, isStreaming: false, error: result.error }
                : msg
            )
          )
          setError(result.error ?? 'Failed to get response')
          setIsLoading(false)
          currentAssistantIdRef.current = null
          currentSessionIdRef.current = null
        } else {
          console.log('[useChat] API call successful, waiting for stream events')
        }
        // Success case is handled by the stream subscription
      } catch (err) {
        console.error('[useChat] API threw exception:', err)
        const errorMessage = err instanceof Error ? err.message : 'Unknown error'
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMessage.id
              ? { ...msg, isStreaming: false, error: errorMessage }
              : msg
          )
        )
        setError(errorMessage)
        setIsLoading(false)
        currentAssistantIdRef.current = null
        currentSessionIdRef.current = null
      }
    },
    [meetingId, isLoading]
  )

  const clearMessages = useCallback(() => {
    const contextKey = getConversationContextKey(meetingId)
    conversationIdByContextRef.current = clearConversationContext(
      conversationIdByContextRef.current,
      contextKey
    )
    setMessages([])
    setError(null)
    currentAssistantIdRef.current = null
    currentSessionIdRef.current = null
    conversationIdRef.current = null
    console.log('[useChat] Messages and conversation cleared')
  }, [meetingId])

  const clearError = useCallback(() => {
    setError(null)
  }, [])

  return {
    messages,
    isLoading,
    error,
    sendMessage,
    clearMessages,
    clearError,
  }
}
