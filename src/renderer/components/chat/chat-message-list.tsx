import { useEffect, useRef } from 'react'
import { ChatMessage } from './chat-message'
import { SUGGESTED_QUESTIONS } from './types'
import type { ChatMessage as ChatMessageType } from './types'

interface ChatMessageListProps {
  messages: ChatMessageType[]
  hasActiveRecording: boolean
  onSuggestionClick: (question: string) => void
}

export function ChatMessageList({
  messages,
  hasActiveRecording,
  onSuggestionClick,
}: ChatMessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const showSuggestions = messages.length === 0 && hasActiveRecording

  return (
    <div
      ref={scrollRef}
      className="flex flex-1 flex-col overflow-y-auto px-4 py-6"
    >
      {showSuggestions ? (
        <SuggestedQuestions onSelect={onSuggestionClick} />
      ) : messages.length === 0 ? (
        <EmptyState hasActiveRecording={hasActiveRecording} />
      ) : (
        <div className="flex flex-col gap-4">
          {messages.map((message) => (
            <ChatMessage key={message.id} message={message} />
          ))}
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  )
}

interface SuggestedQuestionsProps {
  onSelect: (question: string) => void
}

function SuggestedQuestions({ onSelect }: SuggestedQuestionsProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6">
      <div className="text-center">
        <h2 className="text-lg font-medium text-neutral-200">
          Ask about your meeting
        </h2>
        <p className="mt-1 text-sm text-neutral-500">
          Get insights from your meeting transcript
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {SUGGESTED_QUESTIONS.map((question) => (
          <button
            key={question}
            onClick={() => onSelect(question)}
            className="rounded-full border border-neutral-700 px-4 py-2 text-sm text-neutral-300 transition-colors hover:border-neutral-500 hover:bg-neutral-800"
          >
            {question}
          </button>
        ))}
      </div>
    </div>
  )
}

interface EmptyStateProps {
  hasActiveRecording: boolean
}

function EmptyState({ hasActiveRecording }: EmptyStateProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <div className="rounded-full bg-neutral-800 p-4">
        <MicrophoneIcon />
      </div>
      <div>
        <h2 className="text-lg font-medium text-neutral-200">
          {hasActiveRecording
            ? 'Ready to answer questions'
            : 'Start a recording'}
        </h2>
        <p className="mt-1 max-w-sm text-sm text-neutral-500">
          {hasActiveRecording
            ? 'Ask questions about your meeting and get AI-powered answers'
            : 'Record a meeting to enable AI-powered Q&A about your conversation'}
        </p>
      </div>
    </div>
  )
}

function MicrophoneIcon() {
  return (
    <svg
      className="h-8 w-8 text-neutral-500"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
      />
    </svg>
  )
}
