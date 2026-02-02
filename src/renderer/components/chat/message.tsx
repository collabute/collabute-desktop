import { memo, type HTMLAttributes, type ReactNode } from "react"
import { Streamdown } from "streamdown"
import { cn } from "../../lib/utils"
import type { ChatMessage as ChatMessageType } from "./types"

// Message container
interface MessageProps extends HTMLAttributes<HTMLDivElement> {
  from: "user" | "assistant"
}

export function Message({ className, from, ...props }: MessageProps) {
  return (
    <div
      className={cn(
        "group flex w-full max-w-[95%] flex-col gap-2",
        from === "user" ? "ml-auto items-end" : "items-start",
        className
      )}
      {...props}
    />
  )
}

// Message content wrapper
interface MessageContentProps extends HTMLAttributes<HTMLDivElement> {
  from: "user" | "assistant"
}

export function MessageContent({
  children,
  className,
  from,
  ...props
}: MessageContentProps) {
  return (
    <div
      className={cn(
        "flex w-fit max-w-full min-w-0 flex-col gap-2 overflow-hidden text-sm",
        from === "user"
          ? "rounded-2xl bg-amber-600 px-4 py-3 text-white"
          : "text-neutral-100",
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

// Markdown response renderer using Streamdown for AI streaming
interface MessageResponseProps {
  children: string
  className?: string
  isStreaming?: boolean
}

export const MessageResponse = memo(
  ({ children, className, isStreaming }: MessageResponseProps) => (
    <div
      className={cn(
        "prose prose-invert prose-sm max-w-none",
        "[&_p]:mb-2 [&_p:last-child]:mb-0",
        "[&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-4 [&_ul:last-child]:mb-0",
        "[&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:pl-4 [&_ol:last-child]:mb-0",
        "[&_li]:mb-1",
        "[&_code]:rounded [&_code]:bg-neutral-800 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-xs [&_code]:font-mono [&_code]:text-amber-300",
        "[&_pre]:mb-2 [&_pre]:overflow-hidden [&_pre]:rounded-lg [&_pre:last-child]:mb-0",
        "[&_pre_code]:block [&_pre_code]:p-3 [&_pre_code]:overflow-x-auto",
        "[&_a]:text-amber-400 [&_a]:underline hover:[&_a]:text-amber-300",
        "[&_strong]:font-semibold",
        "[&_blockquote]:border-l-2 [&_blockquote]:border-neutral-600 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-neutral-400",
        // Table styles - scrollable container with proper sizing
        "[&_table]:mb-2 [&_table]:block [&_table]:w-full [&_table]:overflow-x-auto [&_table]:rounded-lg [&_table]:border [&_table]:border-neutral-700",
        "[&_thead]:bg-neutral-800/50",
        "[&_th]:whitespace-nowrap [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:text-xs [&_th]:font-medium [&_th]:text-neutral-300",
        "[&_td]:whitespace-nowrap [&_td]:px-3 [&_td]:py-2 [&_td]:text-xs [&_td]:text-neutral-400",
        "[&_tr]:border-b [&_tr]:border-neutral-700/50 [&_tr:last-child]:border-0",
        className
      )}
    >
      <Streamdown parseIncompleteMarkdown={isStreaming}>
        {children}
      </Streamdown>
    </div>
  ),
  (prevProps, nextProps) =>
    prevProps.children === nextProps.children &&
    prevProps.isStreaming === nextProps.isStreaming
)

MessageResponse.displayName = "MessageResponse"

// Message actions container
interface MessageActionsProps extends HTMLAttributes<HTMLDivElement> {}

export function MessageActions({
  className,
  children,
  ...props
}: MessageActionsProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100",
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

// Message action button
interface MessageActionProps
  extends HTMLAttributes<HTMLButtonElement> {
  label: string
  icon: ReactNode
}

export function MessageAction({
  className,
  label,
  icon,
  ...props
}: MessageActionProps) {
  return (
    <button
      type="button"
      className={cn(
        "flex h-7 w-7 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-200",
        className
      )}
      title={label}
      {...props}
    >
      {icon}
      <span className="sr-only">{label}</span>
    </button>
  )
}

// Full chat message component
interface ChatMessageProps {
  message: ChatMessageType
  onCopy?: (content: string) => void
  onRetry?: () => void
}

export function ChatMessage({ message, onCopy, onRetry }: ChatMessageProps) {
  const isUser = message.role === "user"
  const isStreaming = message.isStreaming
  const hasError = !!message.error

  return (
    <Message from={message.role}>
      <MessageContent from={message.role}>
        {isUser ? (
          <span>{message.content}</span>
        ) : (
          <>
            {message.content ? (
              <MessageResponse isStreaming={isStreaming}>
                {message.content}
              </MessageResponse>
            ) : isStreaming ? (
              <StreamingIndicator />
            ) : null}
            {hasError && (
              <div className="flex items-center gap-2 text-red-400 text-xs">
                <ErrorIcon />
                <span>{message.error}</span>
              </div>
            )}
          </>
        )}
      </MessageContent>

      {!isUser && !isStreaming && message.content && (
        <MessageActions>
          {onCopy && (
            <MessageAction
              label="Copy"
              icon={<CopyIcon />}
              onClick={() => onCopy(message.content)}
            />
          )}
          {onRetry && hasError && (
            <MessageAction
              label="Retry"
              icon={<RetryIcon />}
              onClick={onRetry}
            />
          )}
        </MessageActions>
      )}
    </Message>
  )
}

// Streaming indicator
function StreamingIndicator() {
  return (
    <div className="flex items-center gap-1">
      <div className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
      <div
        className="h-2 w-2 animate-pulse rounded-full bg-amber-400"
        style={{ animationDelay: "0.2s" }}
      />
      <div
        className="h-2 w-2 animate-pulse rounded-full bg-amber-400"
        style={{ animationDelay: "0.4s" }}
      />
    </div>
  )
}

// Icons
function CopyIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )
}

function RetryIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polyline points="23 4 23 10 17 10" />
      <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
    </svg>
  )
}

function ErrorIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  )
}
