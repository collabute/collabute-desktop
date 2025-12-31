import { useState, useCallback, useEffect, useRef } from 'react'
import type { ChatMessage } from '../components/chat/types'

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
  const unsubscribeRef = useRef<(() => void) | null>(null)
  const currentAssistantIdRef = useRef<string | null>(null)

  // Subscribe to Q&A stream events
  useEffect(() => {
    const unsubscribe = window.collabute.qa.onStream((event) => {
      const assistantId = currentAssistantIdRef.current
      if (!assistantId) return

      switch (event.type) {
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
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId ? { ...msg, isStreaming: false } : msg
            )
          )
          setIsLoading(false)
          currentAssistantIdRef.current = null
          break

        case 'error':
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
    })

    unsubscribeRef.current = unsubscribe

    return () => {
      unsubscribe()
    }
  }, [])

  const sendMessage = useCallback(
    async (question: string) => {
      if (!meetingId || isLoading) return

      const trimmedQuestion = question.trim()
      if (!trimmedQuestion) return

      setError(null)

      // Add user message
      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: trimmedQuestion,
        timestamp: Date.now(),
      }

      // Add placeholder assistant message
      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
        isStreaming: true,
      }

      currentAssistantIdRef.current = assistantMessage.id
      setMessages((prev) => [...prev, userMessage, assistantMessage])
      setIsLoading(true)

      try {
        const result = await window.collabute.qa.askQuestion(meetingId, {
          question: trimmedQuestion,
        })

        if (!result.success) {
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
        }
        // Success case is handled by the stream subscription
      } catch (err) {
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
