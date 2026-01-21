import { useState, useCallback, useEffect, useRef } from 'react'
import type { ChatMessage, Artifact } from '../components/chat/types'
import type { ChatStreamEvent } from '../../shared/types'
import { getArtifactType } from '../components/chat/artifacts'

interface UseChatOptions {
  meetingId: string | null
}

interface UseChatReturn {
  messages: ChatMessage[]
  isLoading: boolean
  error: string | null
  sendMessage: (question: string) => Promise<void>
  clearMessages: () => void
  clearError: () => void
}

export function useChat({ meetingId }: UseChatOptions): UseChatReturn {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const currentAssistantIdRef = useRef<string | null>(null)
  const conversationIdRef = useRef<string | null>(null)

  console.log('[useChat] Hook initialized with meetingId:', meetingId, 'conversationId:', conversationIdRef.current)

  // Reset conversation when meetingId changes (switching between meeting Q&A and general chat)
  useEffect(() => {
    conversationIdRef.current = null
    console.log('[useChat] Meeting context changed, conversation reset')
  }, [meetingId])

  // Helper to handle stream events (shared between QA and Chat)
  const handleStreamEvent = useCallback((event: ChatStreamEvent) => {
    const assistantId = currentAssistantIdRef.current
    if (!assistantId) {
      console.warn('[useChat] No assistantId set, ignoring stream event')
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
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId
                ? {
                    ...msg,
                    artifacts: msg.artifacts?.map((a) =>
                      a.id === event.toolResult!.id
                        ? {
                            ...a,
                            status: 'complete' as const,
                            data: event.toolResult!.result,
                            type: (event.toolResult!.result?.type as Artifact['type']) || a.type,
                          }
                        : a
                    ),
                  }
                : msg
            )
          )
        }
        break

      case 'chunk':
        if (event.content) {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId
                ? { ...msg, content: msg.content + event.content }
                : msg
            )
          )
        }
        break

      case 'done':
        // Store conversationId from done event for follow-up messages
        if (event.content && event.content.startsWith('conv_')) {
          conversationIdRef.current = event.content
          console.log('[useChat] Stream completed, conversationId:', event.content)
        } else {
          console.log('[useChat] Stream completed')
        }
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantId ? { ...msg, isStreaming: false } : msg
          )
        )
        setIsLoading(false)
        currentAssistantIdRef.current = null
        break

      case 'error':
        console.error('[useChat] Stream error:', event.error)
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantId
              ? { ...msg, isStreaming: false, error: event.error }
              : msg
          )
        )
        setError(event.error ?? 'An error occurred')
        setIsLoading(false)
        currentAssistantIdRef.current = null
        break
    }
  }, [])

  // Subscribe to Q&A stream events (for meeting-specific Q&A)
  useEffect(() => {
    console.log('[useChat] Setting up QA stream subscription')
    // QAStreamEvent is compatible with ChatStreamEvent for chunk/done/error
    const unsubscribe = window.collabute.qa.onStream(handleStreamEvent as (event: { type: string; content?: string; error?: string }) => void)
    return () => {
      console.log('[useChat] Cleaning up QA stream subscription')
      unsubscribe()
    }
  }, [handleStreamEvent])

  // Subscribe to general chat stream events (includes tool_call/tool_result)
  useEffect(() => {
    console.log('[useChat] Setting up Chat stream subscription')
    const unsubscribe = window.collabute.chat.onStream(handleStreamEvent)
    return () => {
      console.log('[useChat] Cleaning up Chat stream subscription')
      unsubscribe()
    }
  }, [handleStreamEvent])

  const sendMessage = useCallback(
    async (question: string) => {
      console.log('[useChat] sendMessage called', { 
        question: question.substring(0, 50), 
        meetingId, 
        isLoading 
      })
      
      if (isLoading) {
        console.warn('[useChat] Cannot send message: already loading')
        return
      }

      const trimmedQuestion = question.trim()
      if (!trimmedQuestion) {
        console.warn('[useChat] Cannot send message: question is empty')
        return
      }

      setError(null)

      // Add user message
      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: trimmedQuestion,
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
      setMessages((prev) => [...prev, userMessage, assistantMessage])
      setIsLoading(true)

      try {
        let result: { success: boolean; error?: string }

        if (meetingId) {
          // Use meeting-specific Q&A API
          console.log('[useChat] Sending question to QA API', { 
            meetingId, 
            question: trimmedQuestion,
          })
          result = await window.collabute.qa.askQuestion(meetingId, {
            question: trimmedQuestion,
          })
        } else {
          // Use general chat API with conversation history
          console.log('[useChat] Sending message to Chat API', {
            message: trimmedQuestion,
            conversationId: conversationIdRef.current,
          })
          result = await window.collabute.chat.sendMessage({
            message: trimmedQuestion,
            conversationId: conversationIdRef.current ?? undefined,
          })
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
      }
    },
    [meetingId, isLoading]
  )

  const clearMessages = useCallback(() => {
    setMessages([])
    setError(null)
    currentAssistantIdRef.current = null
    conversationIdRef.current = null
    console.log('[useChat] Messages and conversation cleared')
  }, [])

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
