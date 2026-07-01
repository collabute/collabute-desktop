import { useMemo } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { StreamStepInfo } from "@shared/types";
import { cn } from "@renderer/lib/utils";
import { selectChatStatus } from "@renderer/features/chat/lib/chat-status";
import type { AssistantMessagePart } from "./types";

interface ChatStatusLineProps {
  traceSteps?: StreamStepInfo[];
  assistantParts?: AssistantMessagePart[];
  isStreaming?: boolean;
  className?: string;
}

/**
 * Single-line status that morphs between the CURRENT phase of an in-flight
 * assistant turn (deliberately not a trace list). The streamed text takes over
 * once it arrives, so this only mounts while the response is still empty.
 */
export function ChatStatusLine({
  traceSteps,
  assistantParts,
  isStreaming,
  className,
}: ChatStatusLineProps) {
  const shouldReduceMotion = useReducedMotion();

  const status = useMemo(
    () => selectChatStatus({ traceSteps, assistantParts, isStreaming }),
    [traceSteps, assistantParts, isStreaming]
  );

  if (!status) return null;

  return (
    <div
      className={cn("flex items-center gap-2", className)}
      role="status"
      aria-live="polite"
    >
      <span
        aria-hidden="true"
        className={cn(
          "h-1.5 w-1.5 shrink-0 rounded-full",
          shouldReduceMotion
            ? "bg-muted-foreground/50"
            : "streaming-indicator-dot"
        )}
      />
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={status.key}
          initial={
            shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 4 }
          }
          animate={{ opacity: 1, y: 0 }}
          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.22, ease: "easeOut" }}
          className="chat-status-label text-[11px] font-medium leading-none tracking-[0.005em]"
        >
          {status.label}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}
