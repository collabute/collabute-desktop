import { CaretDownIcon, HugeiconsIcon } from "@renderer/lib/hugeicons";
import { LinerIcon } from "@hugeicons/core-free-icons";
import { useEffect, useState } from "react";
import type { MeetingDetectedPromptPayload } from "@shared/types";

export function MeetingDetectedOverlay() {
  const [prompt, setPrompt] = useState<MeetingDetectedPromptPayload | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const sourceContext =
    prompt?.sourceApp?.trim() || prompt?.sourceLabel || "Meeting";

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";

    const unsubShow = window.collabute.meetingPrompt.onShow((payload) => {
      setPrompt(payload);
      setIsSubmitting(false);
      setFeedback(null);
    });

    const unsubHide = window.collabute.meetingPrompt.onHide(() => {
      setPrompt(null);
      setIsSubmitting(false);
    });

    return () => {
      unsubShow();
      unsubHide();
    };
  }, []);

  const handleTakeNotes = async () => {
    if (!prompt || isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await window.collabute.meetingPrompt.startRecording({
        eventId: prompt.eventId,
        title: prompt.title,
        meetingUrl: prompt.meetingUrl,
        sourceApp: prompt.sourceApp,
        detectionId: prompt.detectionId,
        calendarAttendees: prompt.calendarAttendees,
      });
      if (result.success) {
        await window.collabute.meetingPrompt.dismiss();
        setPrompt(null);
      } else {
        setFeedback(result.error ?? "Couldn't start note taking for this meeting.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendBot = async () => {
    if (!prompt || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const result = await window.collabute.meetingPrompt.startRecording({
        eventId: prompt.eventId,
        title: prompt.title,
        meetingUrl: prompt.meetingUrl,
        sourceApp: prompt.sourceApp,
        detectionId: prompt.detectionId,
        calendarAttendees: prompt.calendarAttendees,
        captureMode: "BOT",
        captureIdempotencyKey: `desktop:bot:${prompt.eventId}`,
      });
      if (result.success) {
        await window.collabute.meetingPrompt.dismiss();
        setPrompt(null);
      } else {
        setFeedback(result.error ?? "Couldn't send the meeting notetaker.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDismiss = async () => {
    await window.collabute.meetingPrompt.dismiss();
    setPrompt(null);
    setIsSubmitting(false);
  };

  const handleShowActions = async () => {
    if (isSubmitting) {
      return;
    }
    const result = await window.collabute.meetingPrompt.showActions();
    if (result.action === "start-recording") {
      await handleTakeNotes();
      return;
    }
    if (result.action === "send-bot") {
      await handleSendBot();
      return;
    }
    if (result.action === "dismiss") {
      await handleDismiss();
    }
  };

  if (!prompt) {
    return null;
  }

  return (
    <div className="h-full w-full">
      <section
        className="no-drag relative flex h-full w-full items-center gap-2 overflow-hidden rounded-[14px] border border-[#d7d7d9] bg-[#f4f4f6] px-2.5 text-[#202124] shadow-[0_10px_22px_rgba(0,0,0,0.22)]"
        role="dialog"
        aria-live="polite"
        aria-label="Meeting detected"
      >
        <div
          className="h-7 w-px rounded-full border-l border-dashed border-[#c7c7cb]"
          aria-hidden="true"
        />

        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold leading-tight">
            Meeting detected
          </p>
          <p className="mt-0.5 truncate text-[11px] leading-tight text-[#66666f]">
            {sourceContext}
          </p>
          {feedback ? (
            <p className="mt-0.5 truncate text-[10px] leading-tight text-[#b42318]">
              {feedback}
            </p>
          ) : null}
        </div>

        <div className="no-drag inline-flex items-center gap-1.5">
          <button
            type="button"
            className="inline-flex h-[34px] items-center rounded-lg border border-[#d8d8dc] bg-[#efefef] px-2.5 text-[11px] font-medium text-[#4a4a52] transition hover:bg-[#e7e7ea]"
            onClick={() => {
              void handleDismiss();
            }}
            disabled={isSubmitting}
          >
            Later
          </button>

          <button
            type="button"
            className="inline-flex h-[46px] min-w-[170px] items-center justify-between overflow-hidden rounded-xl border border-[#d8d8dc] bg-[#efefef] pl-2.5 text-left transition hover:bg-[#eaeaec] disabled:cursor-not-allowed disabled:opacity-70"
            onClick={() => {
              void handleTakeNotes();
            }}
            disabled={isSubmitting}
          >
            <span className="inline-flex items-center gap-2">
              <img
                src="/logo.png"
                alt="Collabute"
                className="h-6 w-6 rounded-[8px] border border-black/10 object-cover"
              />
              <span className="text-[12px] font-semibold leading-none text-[#1e1f22]">
                {isSubmitting ? "Starting" : "Take Notes"}
              </span>
            </span>
            <span
              className="inline-flex h-full items-center gap-2 border-l border-[#d8d8dc] px-2 text-[#44444b]"
              onClick={(event) => {
                event.stopPropagation();
                void handleShowActions();
              }}
            >
              {isSubmitting ? (
                <HugeiconsIcon
                  icon={LinerIcon}
                  className="h-3.5 w-3.5 animate-spin"
                  weight="bold"
                />
              ) : (
                <CaretDownIcon className="h-3.5 w-3.5" weight="bold" />
              )}
            </span>
          </button>
        </div>
      </section>
    </div>
  );
}
