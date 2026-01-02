import { memo, type HTMLAttributes, type ReactNode } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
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
          ? "rounded-2xl bg-violet-600 px-4 py-3 text-white"
          : "text-neutral-100",
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

// Markdown response renderer
interface MessageResponseProps {
  children: string
  className?: string
}

export const MessageResponse = memo(
  ({ children, className }: MessageResponseProps) => (
    <div className={cn("prose prose-invert prose-sm max-w-none", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
          ul: ({ children }) => (
            <ul className="mb-2 list-disc pl-4 last:mb-0">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="mb-2 list-decimal pl-4 last:mb-0">{children}</ol>
          ),
          li: ({ children }) => <li className="mb-1">{children}</li>,
          code: ({ className, children, ...props }) => {
            const isInline = !className
            return isInline ? (
              <code
                className="rounded bg-neutral-800 px-1.5 py-0.5 text-xs font-mono text-violet-300"
                {...props}
              >
                {children}
              </code>
            ) : (
              <code
                className={cn(
                  "block rounded-lg bg-neutral-800 p-3 text-xs font-mono overflow-x-auto",
                  className
                )}
                {...props}
              >
                {children}
              </code>
            )
          },
          pre: ({ children }) => (
            <pre className="mb-2 overflow-hidden rounded-lg last:mb-0">
              {children}
            </pre>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-violet-400 underline hover:text-violet-300"
            >
              {children}
            </a>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold">{children}</strong>
          ),
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-neutral-600 pl-3 italic text-neutral-400">
              {children}
            </blockquote>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  ),
  (prevProps, nextProps) => prevProps.children === nextProps.children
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
              <MessageResponse>{message.content}</MessageResponse>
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
      <div className="h-2 w-2 animate-pulse rounded-full bg-violet-400" />
      <div
        className="h-2 w-2 animate-pulse rounded-full bg-violet-400"
        style={{ animationDelay: "0.2s" }}
      />
      <div
        className="h-2 w-2 animate-pulse rounded-full bg-violet-400"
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
