import { useEffect, useState } from "react";
import type {
  MeetingEndedPromptPayload,
  MeetingEndedPromptReason,
} from "@shared/types";

function endReasonLabel(reason: MeetingEndedPromptReason): string {
  switch (reason) {
    case "silence":
      return "No call audio for a while";
    case "calendar_end":
      return "Past calendar end";
    case "sleep":
      return "Computer slept";
    case "left_signal":
      return "Left the call";
    case "absent":
    default:
      return "Call app closed";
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
        className="no-drag relative flex h-full w-full items-center gap-2 overflow-hidden rounded-[14px] border border-[#d7d7d9] bg-[#f4f4f6] px-2.5 text-[#202124] shadow-[0_10px_22px_rgba(0,0,0,0.22)]"
        role="status"
        aria-live="polite"
        aria-label="Meeting ended"
      >
        <div
          className="h-7 w-px rounded-full border-l border-dashed border-[#c7c7cb]"
          aria-hidden="true"
        />

        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold leading-tight">
            Meeting ended — stopping notes
          </p>
          <p className="mt-0.5 truncate text-[11px] leading-tight text-[#66666f]">
            {endReasonLabel(prompt.reason)}
            {prompt.sourceApp || prompt.title
              ? ` · ${prompt.sourceApp || prompt.title}`
              : ""}
            {secondsLeft > 0 ? ` · ${secondsLeft}s` : ""}
          </p>
        </div>

        <button
          type="button"
          className="no-drag inline-flex h-[34px] items-center rounded-lg border border-[#d8d8dc] bg-[#efefef] px-2.5 text-[11px] font-medium text-[#4a4a52] transition hover:bg-[#e7e7ea]"
          onClick={() => {
            void handleCancel();
          }}
        >
          Cancel
        </button>
      </section>
    </div>
  );
}
