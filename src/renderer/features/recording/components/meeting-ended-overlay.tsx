import { useEffect, useState } from "react";
import { t } from "@renderer/lib/i18n";
import type {
  MeetingEndedPromptPayload,
  MeetingEndedPromptReason,
} from "@shared/types";

function endReasonLabel(reason: MeetingEndedPromptReason): string {
  switch (reason) {
    case "silence":
      return t("No call audio for a while");
    case "calendar_end":
      return t("Past calendar end");
    case "sleep":
      return t("Computer slept");
    case "left_signal":
      return t("Left the call");
    case "absent":
    default:
      return t("Call app closed");
  }
}

export function MeetingEndedOverlay() {
  const [prompt, setPrompt] = useState<MeetingEndedPromptPayload | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";

    const unsubShow = window.collabute.meetingEndPrompt.onShow((payload) => {
      setPrompt(payload);
      const remainingMs = Math.max(
        0,
        new Date(payload.endsAt).getTime() - Date.now()
      );
      setSecondsLeft(Math.ceil(remainingMs / 1000));
    });

    const unsubHide = window.collabute.meetingEndPrompt.onHide(() => {
      setPrompt(null);
      setSecondsLeft(0);
    });

    return () => {
      unsubShow();
      unsubHide();
    };
  }, []);

  useEffect(() => {
    if (!prompt) return;

    const interval = window.setInterval(() => {
      const remainingMs = Math.max(
        0,
        new Date(prompt.endsAt).getTime() - Date.now()
      );
      setSecondsLeft(Math.ceil(remainingMs / 1000));
    }, 250);

    return () => {
      window.clearInterval(interval);
    };
  }, [prompt]);

  const handleCancel = async () => {
    await window.collabute.meetingEndPrompt.cancel();
    setPrompt(null);
    setSecondsLeft(0);
  };

  if (!prompt) {
    return null;
  }

  return (
    <div className="h-full w-full">
      <section
        className="ui-page-enter no-drag relative flex h-full w-full items-center gap-2 overflow-hidden rounded-[14px] border border-border bg-popover px-2.5 text-foreground shadow-[var(--shadow-floating)]"
        role="status"
        aria-live="polite"
        aria-label={t("Meeting ended")}
      >
        <div
          className="h-7 w-px rounded-full border-s border-dashed border-border"
          aria-hidden="true"
        />

        <div className="min-w-0 flex-1">
          <p className="text-meta font-semibold leading-tight">
            {t("Meeting ended — stopping recording")}
          </p>
          <p className="mt-0.5 truncate text-caption leading-tight text-muted-foreground">
            {endReasonLabel(prompt.reason)}
            {prompt.sourceApp || prompt.title
              ? ` · ${prompt.sourceApp || prompt.title}`
              : ""}
            {secondsLeft > 0 ? (
              <>
                {" · "}
                <span className="font-mono tabular-nums">
                  {t("{seconds}s", { seconds: secondsLeft })}
                </span>
              </>
            ) : null}
          </p>
        </div>

        <button
          type="button"
          className="no-drag inline-flex h-[34px] items-center rounded-full border border-border bg-muted/60 px-3 text-caption font-medium text-foreground transition hover:bg-muted"
          onClick={() => {
            void handleCancel();
          }}
        >
          {t("Keep recording")}
        </button>
      </section>
    </div>
  );
}
