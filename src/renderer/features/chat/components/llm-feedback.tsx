import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Airplane01Icon, ThumbsDownIcon, ThumbsUpIcon } from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ADVANCED_FEATURE_EVENTS,
  HELP_EVENTS,
} from "@renderer/lib/analytics/events";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { cn } from "@renderer/lib/utils";
import { getPostHog } from "@renderer/lib/posthog";

const POSTHOG_LLM_FEEDBACK_SURVEY_ID = "019c9d22-fe77-0000-d103-625ac9e74d0c";
const shownSurveyTraceIds = new Set<string>();

interface LlmFeedbackProps {
  traceId: string;
  className?: string;
}

type FeedbackResponse = "up" | "down";

export function LlmFeedback({ traceId, className }: LlmFeedbackProps) {
  const [response, setResponse] = useState<FeedbackResponse | null>(null);
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const [followUpText, setFollowUpText] = useState("");
  const [followUpSubmitted, setFollowUpSubmitted] = useState(false);
  const responseRef = useRef<FeedbackResponse | null>(null);
  const followUpSubmittedRef = useRef(false);
  const surveyCompletedRef = useRef(false);
  const feedbackDismissedRef = useRef(false);
  const promptShownRef = useRef(false);

  useEffect(() => {
    responseRef.current = response;
  }, [response]);

  useEffect(() => {
    followUpSubmittedRef.current = followUpSubmitted;
  }, [followUpSubmitted]);

  const completeSurvey = useCallback(
    (properties?: Record<string, unknown>) => {
      if (surveyCompletedRef.current) {
        return;
      }

      surveyCompletedRef.current = true;
      trackEvent(HELP_EVENTS.FEEDBACK_SUBMITTED, {
        traceId,
        ...properties,
      });
      trackEvent(ADVANCED_FEATURE_EVENTS.AI_MODEL_FEEDBACK_PROVIDED, {
        traceId,
        ...properties,
      });
      trackEvent(HELP_EVENTS.SURVEY_COMPLETED, {
        traceId,
        ...properties,
      });
    },
    [traceId]
  );

  useEffect(() => {
    if (shownSurveyTraceIds.has(traceId)) return;

    const posthog = getPostHog();
    posthog?.capture("survey shown", {
      $survey_id: POSTHOG_LLM_FEEDBACK_SURVEY_ID,
      $ai_trace_id: traceId,
    });

    shownSurveyTraceIds.add(traceId);
    promptShownRef.current = true;
    trackEvent(HELP_EVENTS.FEEDBACK_PROMPT_SHOWN, {
      traceId,
      surveyId: POSTHOG_LLM_FEEDBACK_SURVEY_ID,
    });
    trackEvent(HELP_EVENTS.SURVEY_STARTED, {
      traceId,
      surveyId: POSTHOG_LLM_FEEDBACK_SURVEY_ID,
    });
  }, [traceId]);

  useEffect(() => {
    return () => {
      if (!promptShownRef.current || surveyCompletedRef.current) {
        return;
      }

      if (
        responseRef.current === "down" &&
        !followUpSubmittedRef.current &&
        !feedbackDismissedRef.current
      ) {
        feedbackDismissedRef.current = true;
        trackEvent(HELP_EVENTS.SURVEY_ABANDONED, {
          traceId,
          rating: "down",
        });
        trackEvent(HELP_EVENTS.FEEDBACK_DISMISSED, {
          traceId,
          stage: "follow_up",
        });
        return;
      }

      if (!responseRef.current && !feedbackDismissedRef.current) {
        feedbackDismissedRef.current = true;
        trackEvent(HELP_EVENTS.FEEDBACK_DISMISSED, {
          traceId,
          stage: "prompt",
        });
      }
    };
  }, [traceId]);

  const handleRespond = useCallback(
    (nextResponse: FeedbackResponse) => {
      if (response) return;

      const nextSubmissionId = crypto.randomUUID();
      setResponse(nextResponse);
      setSubmissionId(nextSubmissionId);

      const posthog = getPostHog();
      posthog?.capture("survey sent", {
        $survey_id: POSTHOG_LLM_FEEDBACK_SURVEY_ID,
        $survey_response: nextResponse === "up" ? 1 : 2,
        $ai_trace_id: traceId,
        $survey_submission_id: nextSubmissionId,
        $survey_completed: nextResponse === "up",
      });

      trackEvent(ADVANCED_FEATURE_EVENTS.AI_RESPONSE_RATED, {
        traceId,
        rating: nextResponse,
        submissionId: nextSubmissionId,
      });

      if (nextResponse === "up") {
        completeSurvey({
          rating: nextResponse,
          submissionId: nextSubmissionId,
          hasComment: false,
        });
      }
    },
    [completeSurvey, response, traceId]
  );

  const submitFollowUp = useCallback(() => {
    if (response !== "down" || !submissionId || followUpSubmitted) return;

    const trimmedFeedback = followUpText.trim();
    if (!trimmedFeedback) return;

    const posthog = getPostHog();
    posthog?.capture("survey sent", {
      $survey_id: POSTHOG_LLM_FEEDBACK_SURVEY_ID,
      $survey_response_1: trimmedFeedback,
      $ai_trace_id: traceId,
      $survey_submission_id: submissionId,
      $survey_completed: true,
    });

    setFollowUpSubmitted(true);
    completeSurvey({
      rating: "down",
      submissionId,
      hasComment: true,
      feedbackLength: trimmedFeedback.length,
    });
  }, [
    completeSurvey,
    followUpSubmitted,
    followUpText,
    response,
    submissionId,
    traceId,
  ]);

  const skipFollowUp = useCallback(() => {
    if (response !== "down" || !submissionId || followUpSubmitted) return;

    const posthog = getPostHog();
    posthog?.capture("survey sent", {
      $survey_id: POSTHOG_LLM_FEEDBACK_SURVEY_ID,
      $ai_trace_id: traceId,
      $survey_submission_id: submissionId,
      $survey_completed: true,
    });

    setFollowUpSubmitted(true);
    completeSurvey({
      rating: "down",
      submissionId,
      hasComment: false,
      skippedFollowUp: true,
    });
  }, [completeSurvey, followUpSubmitted, response, submissionId, traceId]);

  return (
    <div className={cn("!mt-4 rounded-md` py-2", className)}>
      <div className="flex items-center justify-start gap-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleRespond("up")}
            disabled={Boolean(response)}
            aria-label="Mark response as helpful"
            aria-pressed={response === "up"}
            className={cn(
              "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors",
              "hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60",
              response === "up" &&
                "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
            )}
          >
            <HugeiconsIcon icon={ThumbsUpIcon} size={14} weight={response === "up" ? "fill" : "regular"} />
          </button>
          <button
            type="button"
            onClick={() => handleRespond("down")}
            disabled={Boolean(response)}
            aria-label="Mark response as unhelpful"
            aria-pressed={response === "down"}
            className={cn(
              "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors",
              "hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60",
              response === "down" &&
                "border-red-500/40 bg-red-500/15 text-red-300"
            )}
          >
            <HugeiconsIcon icon={ThumbsDownIcon} size={14} weight={response === "down" ? "fill" : "regular"} />
          </button>
        </div>
      </div>

      {response === "up" && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          Thanks for the feedback.
        </p>
      )}

      {response === "down" && !followUpSubmitted && (
        <div className="mt-2 space-y-2">
          <textarea
            value={followUpText}
            onChange={(event) => setFollowUpText(event.target.value)}
            placeholder="What went wrong?"
            className="w-full resize-y rounded-md border border-border/60 bg-background px-2 py-1.5 text-[12px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-accent"
            rows={3}
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={skipFollowUp}
              className="rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={submitFollowUp}
              disabled={!followUpText.trim()}
              className="inline-flex items-center gap-1 rounded-md border border-border/70 px-2 py-1 text-[11px] text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
            >
              <HugeiconsIcon icon={Airplane01Icon} size={12} />
              Send
            </button>
          </div>
        </div>
      )}

      {response === "down" && followUpSubmitted && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          Thanks for the details.
        </p>
      )}
    </div>
  );
}
