import { useCallback, useEffect, useState } from "react";
import {
  PaperPlaneTiltIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { getPostHog } from "../../lib/posthog";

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

  useEffect(() => {
    if (shownSurveyTraceIds.has(traceId)) return;

    const posthog = getPostHog();
    if (!posthog) return;

    posthog.capture("survey shown", {
      $survey_id: POSTHOG_LLM_FEEDBACK_SURVEY_ID,
      $ai_trace_id: traceId,
    });

    shownSurveyTraceIds.add(traceId);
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
    },
    [response, traceId]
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
  }, [followUpSubmitted, followUpText, response, submissionId, traceId]);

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
  }, [followUpSubmitted, response, submissionId, traceId]);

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
            <ThumbsUpIcon
              size={14}
              weight={response === "up" ? "fill" : "regular"}
            />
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
            <ThumbsDownIcon
              size={14}
              weight={response === "down" ? "fill" : "regular"}
            />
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
              <PaperPlaneTiltIcon size={12} />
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
