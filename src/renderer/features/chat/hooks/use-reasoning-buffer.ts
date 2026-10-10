import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  appendAssistantReasoning,
  type ReasoningMessage,
} from "@renderer/features/chat/lib/chat-reasoning";

const REASONING_BATCH_MS = 32;

/**
 * Batches streamed thinking deltas into one state update per frame-ish window,
 * the same way assistant text chunks are batched.
 */
export function useReasoningBuffer<T extends ReasoningMessage>(
  setMessages: Dispatch<SetStateAction<T[]>>
) {
  const pendingRef = useRef<Record<string, string>>({});
  const timerRef = useRef<number | null>(null);

  const flushReasoning = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const pending = pendingRef.current;
    const ids = Object.keys(pending);
    if (ids.length === 0) return;
    pendingRef.current = {};
    const now = Date.now();
    setMessages((prev) =>
      ids.reduce(
        (messages, id) => appendAssistantReasoning(messages, id, pending[id], now),
        prev
      )
    );
  }, [setMessages]);

  const pushReasoning = useCallback(
    (assistantId: string, text: string) => {
      if (!text) return;
      pendingRef.current[assistantId] = `${pendingRef.current[assistantId] ?? ""}${text}`;
      if (timerRef.current === null) {
        timerRef.current = window.setTimeout(flushReasoning, REASONING_BATCH_MS);
      }
    },
    [flushReasoning]
  );

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    []
  );

  return { pushReasoning, flushReasoning };
}
