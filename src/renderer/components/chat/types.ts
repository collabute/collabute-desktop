export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: number
  isStreaming?: boolean
  error?: string
}

export interface ChatState {
  messages: ChatMessage[]
  isLoading: boolean
  error: string | null
}

export const SUGGESTED_QUESTIONS = [
  'Summarize the meeting',
  'What were the action items?',
  'What were the key decisions made?',
  'Who participated in the discussion?',
] as const
