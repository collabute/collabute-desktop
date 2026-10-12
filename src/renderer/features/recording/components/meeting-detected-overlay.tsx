import { CaretDownIcon, HugeiconsIcon } from "@renderer/lib/hugeicons";
import { LinerIcon } from "@hugeicons/core-free-icons";
import { useEffect, useState } from "react";
import type { MeetingDetectedPromptPayload } from "@shared/types";
import { t } from "@renderer/lib/i18n";

export function MeetingDetectedOverlay() {
  const [prompt, setPrompt] = useState<MeetingDetectedPromptPayload | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const sourceContext =
    prompt?.sourceApp?.trim() || prompt?.sourceLabel || t("Meeting");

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
          result.error ?? t("Couldn't start note taking for this meeting.")
        );
      }
    } catch {
      setFeedback(t("Could not start the notetaker. Please try again."));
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
        setFeedback(result.error ?? t("Couldn't send the meeting notetaker."));
      }
    } catch {
      setFeedback(t("Could not start the notetaker. Please try again."));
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
        aria-label={t("Meeting detected")}
      >
        <div
          className="h-7 w-px rounded-full border-s border-dashed border-border"
          aria-hidden="true"
        />

        <div className="min-w-0 flex-1">
          <p className="text-meta font-semibold leading-tight">
            {t("Meeting detected")}
          </p>
          <p className="mt-0.5 truncate text-caption leading-tight text-muted-foreground">
            {sourceContext}
          </p>
          {feedback ? (
            <p className="mt-0.5 truncate text-micro leading-tight text-destructive">
              {feedback}
            </p>
          ) : null}
        </div>

        <div className="no-drag inline-flex items-center gap-1.5">
          <button
            type="button"
            className="inline-flex h-[34px] items-center rounded-full border border-border bg-muted/60 px-3 text-caption font-medium text-foreground transition hover:bg-muted"
            onClick={() => {
              void handleDismiss();
            }}
            disabled={isSubmitting}
          >
            {t("Not now")}
          </button>

          <div className="inline-flex h-[46px] min-w-[170px] overflow-hidden rounded-full border border-border bg-muted/60">
            <button
              type="button"
              onClick={() => void handleTakeNotes()}
              disabled={isSubmitting}
              className="inline-flex flex-1 items-center gap-2 ps-2 pe-3 text-start transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
            >
              <img
                src="/logo.png"
                alt=""
                className="h-7 w-7 rounded-full object-cover"
              />
              <span className="text-meta font-semibold leading-none">
                {isSubmitting ? t("Starting…") : t("Take notes")}
              </span>
            </button>
            <button
              type="button"
              aria-label={t("More recording options")}
              aria-haspopup="menu"
              disabled={isSubmitting}
              onClick={() => void handleShowActions()}
              className="inline-flex w-10 items-center justify-center border-s border-border pe-0.5 text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2 disabled:opacity-70"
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
