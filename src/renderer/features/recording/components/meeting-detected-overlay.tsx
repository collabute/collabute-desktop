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
        setFeedback(
          result.error ?? "Couldn't start note taking for this meeting."
        );
      }
    } catch {
      setFeedback("Could not start the notetaker. Please try again.");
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
    } catch {
      setFeedback("Could not start the notetaker. Please try again.");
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
        className="ui-page-enter no-drag relative flex h-full w-full items-center gap-2 overflow-hidden rounded-[14px] border border-border bg-popover px-2.5 text-foreground shadow-[var(--shadow-floating)]"
        role="dialog"
        aria-live="polite"
        aria-label="Meeting detected"
      >
        <div
          className="h-7 w-px rounded-full border-l border-dashed border-border"
          aria-hidden="true"
        />

        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold leading-tight">
            Meeting detected
          </p>
          <p className="mt-0.5 truncate text-[11px] leading-tight text-muted-foreground">
            {sourceContext}
          </p>
          {feedback ? (
            <p className="mt-0.5 truncate text-[10px] leading-tight text-destructive">
              {feedback}
            </p>
          ) : null}
        </div>

        <div className="no-drag inline-flex items-center gap-1.5">
          <button
            type="button"
            className="inline-flex h-[34px] items-center rounded-lg border border-border bg-muted/60 px-2.5 text-[11px] font-medium text-foreground transition hover:bg-muted"
            onClick={() => {
              void handleDismiss();
            }}
            disabled={isSubmitting}
          >
            Not now
          </button>

          <div className="inline-flex h-[46px] min-w-[170px] overflow-hidden rounded-xl border border-border bg-muted/60">
            <button
              type="button"
              onClick={() => void handleTakeNotes()}
              disabled={isSubmitting}
              className="inline-flex flex-1 items-center gap-2 px-2.5 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
            >
              <img
                src="/logo.png"
                alt=""
                className="h-6 w-6 rounded-lg border border-border object-cover"
              />
              <span className="text-[12px] font-semibold leading-none">
                {isSubmitting ? "Starting…" : "Take notes"}
              </span>
            </button>
            <button
              type="button"
              aria-label="More recording options"
              aria-haspopup="menu"
              disabled={isSubmitting}
              onClick={() => void handleShowActions()}
              className="inline-flex w-9 items-center justify-center border-l border-border text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2 disabled:opacity-70"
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
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
