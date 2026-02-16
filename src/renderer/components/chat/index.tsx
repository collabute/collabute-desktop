import { useCallback, useEffect, useState, memo } from "react"
import { AnimatePresence } from "framer-motion"
import type { RecordingState } from "../../../shared/types"
import { useChat } from "../../hooks/use-chat"
import { useThrottledAudioLevel } from "../../hooks/use-throttled-audio-level"
import { Conversation, ConversationEmptyState } from "./conversation"
import { ChatMessage } from "./message"
import { PromptInput } from "./prompt-input"
import { Suggestions, Suggestion, DEFAULT_MEETING_SUGGESTIONS } from "./suggestions"

interface ChatInterfaceProps {
  recording: RecordingState | null
  onStartRecording: () => Promise<void> // Simplified - uses system default microphone
  onStopRecording: () => Promise<void>
}

export const ChatInterface = memo(function ChatInterface({
  recording,
  onStartRecording,
  onStopRecording,
}: ChatInterfaceProps) {
  const meetingId = recording?.meetingId ?? null
  const hasActiveRecording = recording?.status === "recording" && !!meetingId
  const [rawAudioLevel, setRawAudioLevel] = useState(0)

  console.log("[ChatInterface] Render state:", {
    recordingStatus: recording?.status,
    meetingId,
    hasActiveRecording,
    recordingFull: recording,
  })

  const { messages, isLoading, sendMessage, clearMessages } = useChat({
    meetingId,
  })

  // Subscribe to audio level updates and throttle them
  useEffect(() => {
    const unsubscribe = window.collabute.recording.onAudioLevel((level) => {
      setRawAudioLevel(level)
    })
    return () => unsubscribe()
  }, [])

  // Throttle audio level updates to max 30fps
  const audioLevel = useThrottledAudioLevel(rawAudioLevel, 30)

  // Clear messages when meeting changes
  useEffect(() => {
    clearMessages()
  }, [meetingId, clearMessages])

  const handleSuggestionClick = useCallback(
    (question: string) => {
      console.log("[ChatInterface] Suggestion clicked:", {
        question,
        hasActiveRecording,
        meetingId,
      })
      if (hasActiveRecording) {
        sendMessage(question)
      } else {
        console.warn("[ChatInterface] Cannot send suggestion: no active recording")
      }
    },
    [hasActiveRecording, sendMessage, meetingId]
  )

  const handleSend = useCallback(
    (message: string) => {
      console.log("[ChatInterface] handleSend called:", {
        message,
        hasActiveRecording,
        meetingId,
        recordingStatus: recording?.status,
      })
      if (hasActiveRecording) {
        sendMessage(message)
      } else {
        console.warn("[ChatInterface] Cannot send message: no active recording", {
          hasActiveRecording,
          recordingStatus: recording?.status,
          meetingId,
        })
      }
    },
    [hasActiveRecording, sendMessage, meetingId, recording?.status]
  )

  const handleCopy = useCallback((content: string) => {
    navigator.clipboard.writeText(content)
  }, [])

  // Create a recording state with live audio level
  const recordingWithLiveLevel: RecordingState | null = recording
    ? { ...recording, audioLevel }
    : null

  const showEmptyState = messages.length === 0

  return (
    <div className="flex h-full flex-col">
      <Conversation>
        {showEmptyState ? (
          <ConversationEmptyState
            title={hasActiveRecording ? "Ask a question" : "Start recording"}
            description={
              hasActiveRecording
                ? "Ask questions about your meeting in real-time"
                : "Start a recording to enable AI chat"
            }
          >
            {hasActiveRecording && (
              <div className="mt-6 w-full max-w-2xl">
                <Suggestions>
                  {DEFAULT_MEETING_SUGGESTIONS.map((suggestion) => (
                    <Suggestion
                      key={suggestion}
                      suggestion={suggestion}
                      onClick={handleSuggestionClick}
                    />
                  ))}
                </Suggestions>
              </div>
            )}
          </ConversationEmptyState>
        ) : (
          <AnimatePresence mode="popLayout">
            {/* Limit to last 100 messages for performance (virtual scrolling) */}
            {messages.slice(-100).map((message) => (
              <ChatMessage
                key={message.id}
                message={message}
                onCopy={handleCopy}
              />
            ))}
          </AnimatePresence>
        )}
      </Conversation>

      <PromptInput
        recording={recordingWithLiveLevel}
        isLoading={isLoading}
        onSend={handleSend}
        onStartRecording={onStartRecording}
        onStopRecording={onStopRecording}
      />
    </div>
  )
}, (prevProps, nextProps) => {
  // Custom comparison - only re-render if recording status or meetingId changes
  return (
    prevProps.recording?.status === nextProps.recording?.status &&
    prevProps.recording?.meetingId === nextProps.recording?.meetingId &&
    prevProps.onStartRecording === nextProps.onStartRecording &&
    prevProps.onStopRecording === nextProps.onStopRecording
  )
})

// Re-export components for external use
export { ChatMessage } from "./message"
export { Conversation, ConversationEmptyState } from "./conversation"
export { PromptInput } from "./prompt-input"
export { Suggestions, Suggestion, DEFAULT_MEETING_SUGGESTIONS } from "./suggestions"
export type { ChatMessage as ChatMessageType } from "./types"
