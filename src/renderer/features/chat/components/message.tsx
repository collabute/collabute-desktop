import {
  DOCUMENT_CITATION_EVENT,
  parseDocumentCitation,
} from "@renderer/features/documents/lib/document-citations";
import { memo } from "react";
import { motion, type HTMLMotionProps, useReducedMotion } from "framer-motion";
import { Streamdown } from "streamdown";
import { code } from "@streamdown/code";
import { cn } from "@renderer/lib/utils";
import { STREAMDOWN_LINK_SAFETY } from "@renderer/lib/streamdown-link-safety";
import {
  OPENMOJI_REHYPE_PLUGINS,
  OPENMOJI_STREAMDOWN_COMPONENTS,
} from "@renderer/features/chat/lib/openmoji";
import { splitStreamingMarkdown } from "@renderer/features/chat/lib/split-streaming-markdown";

const MESSAGE_LAYOUT_TRANSITION = {
  type: "spring" as const,
  bounce: 0.16,
  duration: 0.34,
};

// Hoisted so Streamdown receives a stable reference every render (a fresh
// `{ code }` object on the streaming hot path defeats its internal memoization).
const STREAMDOWN_PLUGINS = { code };

const STREAMDOWN_ANIMATION = {
  animation: "blurIn",
  duration: 250,
  easing: "ease-out",
} as const;

const STREAMDOWN_CONTROLS = {
  table: false,
} as const;

// Message content wrapper
interface MessageContentProps extends Omit<HTMLMotionProps<"div">, "from"> {
  from: "user" | "assistant";
  isStreaming?: boolean;
}

export function MessageContent({
  children,
  className,
  from,
  isStreaming,
  ...props
}: MessageContentProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      layout={!shouldReduceMotion && !isStreaming}
      initial={false}
      transition={
        shouldReduceMotion || isStreaming
          ? { duration: 0 }
          : { layout: MESSAGE_LAYOUT_TRANSITION }
      }
      className={cn(
        "flex w-fit max-w-full min-w-0 flex-col gap-2 overflow-hidden text-sm",
        from === "user"
          ? "rounded-[20px] rounded-ee-md bg-chat-raised px-3.5 py-2 text-[14px] leading-[22px] text-foreground"
          : "text-foreground",
        className
      )}
      {...props}
    >
      {children}
    </motion.div>
  );
}

// Markdown response renderer using Streamdown for AI streaming
interface MessageResponseProps {
  children: string;
  className?: string;
  isStreaming?: boolean;
  /** Cloudflare-style answers have no caret. Default keeps other surfaces. */
  showCaret?: boolean;
}

const MarkdownBlock = memo(
  function MarkdownBlock({
    markdown,
    isStreaming,
    showCaret,
    shouldReduceMotion,
  }: {
    markdown: string;
    isStreaming: boolean;
    showCaret: boolean;
    shouldReduceMotion: boolean;
  }) {
    if (!markdown) return null;

    return (
      <Streamdown
        animated={
          shouldReduceMotion || isStreaming ? undefined : STREAMDOWN_ANIMATION
        }
        parseIncompleteMarkdown={isStreaming}
        plugins={STREAMDOWN_PLUGINS}
        components={OPENMOJI_STREAMDOWN_COMPONENTS}
        rehypePlugins={OPENMOJI_REHYPE_PLUGINS}
        caret={showCaret ? "block" : undefined}
        isAnimating={isStreaming && showCaret}
        controls={STREAMDOWN_CONTROLS}
        linkSafety={STREAMDOWN_LINK_SAFETY}
      >
        {markdown}
      </Streamdown>
    );
  },
  (prevProps, nextProps) =>
    prevProps.markdown === nextProps.markdown &&
    prevProps.isStreaming === nextProps.isStreaming &&
    prevProps.showCaret === nextProps.showCaret &&
    prevProps.shouldReduceMotion === nextProps.shouldReduceMotion
);

export const MessageResponse = memo(
  ({
    children,
    className,
    isStreaming,
    showCaret = true,
  }: MessageResponseProps) => {
    const shouldReduceMotion = useReducedMotion();
    const { stable, tail } = splitStreamingMarkdown(
      children,
      Boolean(isStreaming)
    );

    return (
      <div
        dir="auto"
        onClickCapture={(event) => {
          const anchor = (event.target as Element).closest("a[href]");
          const href = anchor?.getAttribute("href");
          if (!href || !parseDocumentCitation(href)) return;
          event.preventDefault();
          event.stopPropagation();
          window.dispatchEvent(
            new CustomEvent(DOCUMENT_CITATION_EVENT, { detail: href })
          );
        }}
        className={cn("relative max-w-none text-sm leading-relaxed", className)}
      >
        <MarkdownBlock
          markdown={stable}
          isStreaming={false}
          showCaret={false}
          shouldReduceMotion={Boolean(shouldReduceMotion)}
        />
        <MarkdownBlock
          markdown={tail}
          isStreaming={Boolean(isStreaming)}
          showCaret={showCaret}
          shouldReduceMotion={Boolean(shouldReduceMotion)}
        />
      </div>
    );
  },
  (prevProps, nextProps) =>
    prevProps.children === nextProps.children &&
    prevProps.className === nextProps.className &&
    prevProps.isStreaming === nextProps.isStreaming &&
    prevProps.showCaret === nextProps.showCaret
);

MessageResponse.displayName = "MessageResponse";
