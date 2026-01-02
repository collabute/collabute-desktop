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

  console.log('[useChat] Hook initialized with meetingId:', meetingId, 'type:', typeof meetingId)

  // Subscribe to Q&A stream events
  useEffect(() => {
    console.log('[useChat] Setting up QA stream subscription')
    const unsubscribe = window.collabute.qa.onStream((event) => {
      console.log('[useChat] Received stream event:', event.type, event)
      const assistantId = currentAssistantIdRef.current
      if (!assistantId) {
        console.warn('[useChat] No assistantId set, ignoring stream event')
        return
      }

      switch (event.type) {
        case 'chunk':
          if (event.content) {
            console.log('[useChat] Processing chunk:', event.content.substring(0, 50))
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
          console.log('[useChat] Stream completed')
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
    })

    unsubscribeRef.current = unsubscribe

    return () => {
      console.log('[useChat] Cleaning up QA stream subscription')
      unsubscribe()
    }
  }, [])

  const sendMessage = useCallback(
    async (question: string) => {
      console.log('[useChat] sendMessage called', { 
        question: question.substring(0, 50), 
        meetingId, 
        isLoading 
      })
      
      if (!meetingId) {
        console.error('[useChat] Cannot send message: meetingId is null/undefined')
        return
      }
      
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

      console.log('[useChat] Sending question to QA API', { 
        meetingId, 
        question: trimmedQuestion,
        assistantMessageId: assistantMessage.id 
      })

      try {
        const result = await window.collabute.qa.askQuestion(meetingId, {
          question: trimmedQuestion,
        })

        console.log('[useChat] QA API response:', result)

        if (!result.success) {
          console.error('[useChat] QA API returned failure:', result.error)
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
          console.log('[useChat] QA API call successful, waiting for stream events')
        }
        // Success case is handled by the stream subscription
      } catch (err) {
        console.error('[useChat] QA API threw exception:', err)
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
