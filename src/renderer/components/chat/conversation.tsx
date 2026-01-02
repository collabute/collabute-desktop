import {
  useRef,
  useEffect,
  useCallback,
  useState,
  type HTMLAttributes,
  type ReactNode,
} from "react"
import { cn } from "../../lib/utils"

// Conversation container with auto-scroll
interface ConversationProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode
}

export function Conversation({ className, children, ...props }: ConversationProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [isAtBottom, setIsAtBottom] = useState(true)
  const [showScrollButton, setShowScrollButton] = useState(false)

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior,
      })
    }
  }, [])

  const handleScroll = useCallback(() => {
    if (!scrollRef.current) return
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current
    const threshold = 100
    const atBottom = scrollHeight - scrollTop - clientHeight < threshold
    setIsAtBottom(atBottom)
    setShowScrollButton(!atBottom)
  }, [])

  // Auto-scroll when new content is added and user is at bottom
  useEffect(() => {
    if (isAtBottom) {
      scrollToBottom("smooth")
    }
  }, [children, isAtBottom, scrollToBottom])

  // Initial scroll to bottom
  useEffect(() => {
    scrollToBottom("instant")
  }, [scrollToBottom])

  return (
    <div className={cn("relative flex-1 overflow-hidden", className)} {...props}>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto"
      >
        <div className="flex flex-col gap-6 p-4">{children}</div>
      </div>
      {showScrollButton && (
        <ScrollToBottomButton onClick={() => scrollToBottom("smooth")} />
      )}
    </div>
  )
}

// Scroll to bottom button
interface ScrollToBottomButtonProps {
  onClick: () => void
}

function ScrollToBottomButton({ onClick }: ScrollToBottomButtonProps) {
  return (
    <button
      onClick={onClick}
      className="absolute bottom-4 left-1/2 -translate-x-1/2 flex h-8 w-8 items-center justify-center rounded-full border border-neutral-700 bg-neutral-900 text-neutral-400 shadow-lg transition-all hover:bg-neutral-800 hover:text-neutral-200"
      aria-label="Scroll to bottom"
    >
      <svg
        className="h-4 w-4"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <polyline points="6 9 12 15 18 9" />
      </svg>
    </button>
  )
}

// Empty state for conversation
interface ConversationEmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  title?: string
  description?: string
  icon?: ReactNode
}

export function ConversationEmptyState({
  className,
  title = "Start a conversation",
  description = "Ask questions about your meeting",
  icon,
  children,
  ...props
}: ConversationEmptyStateProps) {
  return (
    <div
      className={cn(
        "flex h-full flex-col items-center justify-center gap-4 p-8 text-center",
        className
      )}
      {...props}
    >
      {children ?? (
        <>
          {icon ?? (
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-500/10 text-violet-400">
              <svg
                className="h-6 w-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </div>
          )}
          <div className="space-y-1">
            <h3 className="font-medium text-neutral-200">{title}</h3>
            <p className="text-sm text-neutral-500">{description}</p>
          </div>
        </>
      )}
    </div>
  )
}
