import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ThumbsDownIcon, ThumbsUpIcon } from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ADVANCED_FEATURE_EVENTS,
  HELP_EVENTS,
} from "@renderer/lib/analytics/events";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { t } from "@renderer/lib/i18n";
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
    <div className={cn("!mt-1 py-1", className)}>
      <div className="flex items-center justify-start gap-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleRespond("up")}
            disabled={Boolean(response)}
            aria-label={t("Mark response as helpful")}
            aria-pressed={response === "up"}
            className={cn(
              "inline-flex h-7 w-7 items-center justify-center rounded-lg text-chat-faint transition-colors",
              "hover:bg-chat-raised hover:text-foreground disabled:cursor-default",
              response === "up" && "bg-success/10 text-success",
              response && response !== "up" && "opacity-40"
            )}
          >
            <HugeiconsIcon
              icon={ThumbsUpIcon}
              size={14}
              weight={response === "up" ? "fill" : "regular"}
            />
          </button>
          <button
            type="button"
            onClick={() => handleRespond("down")}
            disabled={Boolean(response)}
            aria-label={t("Mark response as unhelpful")}
            aria-pressed={response === "down"}
            className={cn(
              "inline-flex h-7 w-7 items-center justify-center rounded-lg text-chat-faint transition-colors",
              "hover:bg-chat-raised hover:text-foreground disabled:cursor-default",
              response === "down" && "bg-destructive/10 text-destructive",
              response && response !== "down" && "opacity-40"
            )}
          >
            <HugeiconsIcon
              icon={ThumbsDownIcon}
              size={14}
              weight={response === "down" ? "fill" : "regular"}
            />
          </button>
        </div>
      </div>

      {response === "up" && (
        <p className="mt-1.5 text-xs text-chat-faint">
          {t("Thanks for the feedback.")}
        </p>
      )}

      {response === "down" && !followUpSubmitted && (
        <div className="mt-2 max-w-md space-y-2 rounded-[14px] border border-border bg-card p-3 shadow-chat">
          <p className="text-small font-medium leading-5 text-foreground">
            {t("What went wrong?")}
          </p>
          <textarea
            value={followUpText}
            onChange={(event) => setFollowUpText(event.target.value)}
            placeholder={t("Tell us more")}
            className="min-h-16 w-full resize-y rounded-lg border border-border bg-chat-inset px-2.5 py-2 text-small leading-5 text-foreground outline-none placeholder:text-chat-faint focus-visible:border-chat-border-strong focus-visible:ring-2 focus-visible:ring-accent/20"
            rows={3}
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={skipFollowUp}
              className="h-[30px] rounded-lg px-3 text-small font-medium text-muted-foreground transition-colors hover:bg-chat-raised hover:text-foreground"
            >
              {t("Skip")}
            </button>
            <button
              type="button"
              onClick={submitFollowUp}
              disabled={!followUpText.trim()}
              className="h-[30px] rounded-lg bg-foreground px-3 text-small font-medium text-background transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t("Send feedback")}
            </button>
          </div>
        </div>
      )}

      {response === "down" && followUpSubmitted && (
        <p className="mt-1.5 text-xs text-chat-faint">
          {t("Thanks for the details.")}
        </p>
      )}
    </div>
  );
}
