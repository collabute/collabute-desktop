import { t } from "@renderer/lib/i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { buildRetrievalConfig } from "@shared/retrieval-contract";

export type RoutinePreviewStatus = "idle" | "running" | "done" | "error";

interface RunPreviewOptions {
  meetingId?: string;
}

export function useRoutinePreview() {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<RoutinePreviewStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);

  const detachStream = useCallback(() => {
    unsubscribeRef.current?.();
    unsubscribeRef.current = null;
  }, []);

  const reset = useCallback(() => {
    detachStream();
    sessionIdRef.current = null;
    setText("");
    setError(null);
    setStatus("idle");
  }, [detachStream]);

  const run = useCallback(
    async (prompt: string, options?: RunPreviewOptions) => {
      const chat = window.collabute?.chat;
      if (!chat) {
        setStatus("error");
        setError(t("Chat is not ready yet. Try again in a moment."));
        return;
      }

      const sessionId = crypto.randomUUID();
      sessionIdRef.current = sessionId;
      setText("");
      setError(null);
      setStatus("running");
      detachStream();

      unsubscribeRef.current = chat.onStream((event) => {
        if (event.sessionId && event.sessionId !== sessionId) return;
        if (sessionIdRef.current !== sessionId) return;

        if (event.type === "chunk" && typeof event.content === "string") {
          setText((current) => `${current}${event.content}`);
          return;
        }

        if (event.type === "done") {
          setStatus("done");
          detachStream();
          return;
        }

        if (event.type === "error") {
          setStatus("error");
          setError(event.error ?? t("Couldn't run this"));
          detachStream();
        }
      });

      const retrieval = buildRetrievalConfig(
        prompt.slice(0, 240),
        options?.meetingId ? "meeting" : "home",
        { meetingId: options?.meetingId }
      );

      const result = await chat.sendMessage(
        {
          message: prompt,
          meetingId: options?.meetingId,
          retrieval,
        },
        sessionId
      );

      if (sessionIdRef.current !== sessionId) return;

      if (!result.success) {
        setStatus("error");
        setError(result.error ?? t("Couldn't run this"));
        detachStream();
      }
    },
    [detachStream]
  );

  useEffect(() => detachStream, [detachStream]);

  return { text, status, error, run, reset };
}
