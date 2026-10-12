import { useCallback, useState } from "react";
import type {
  BlockerEscalationPrepareRequest,
  BlockerEscalationPrepareResponse,
  BlockerEscalationSlackDraftResponse,
} from "@shared/types";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { BLOCKER_ESCALATION_EVENTS } from "@renderer/lib/analytics/events";
import { extractCreatedTicketFromConfirmResult } from "@renderer/features/tasks/lib/blocker-escalation-utils";
import { t } from "@renderer/lib/i18n";

export function useBlockerEscalation() {
  const [prepareResponse, setPrepareResponse] =
    useState<BlockerEscalationPrepareResponse | null>(null);
  const [slackDraft, setSlackDraft] =
    useState<BlockerEscalationSlackDraftResponse | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isLoadingSlackDraft, setIsLoadingSlackDraft] = useState(false);
  const [isSendingSlack, setIsSendingSlack] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdTicket, setCreatedTicket] = useState<{
    key: string;
    url?: string;
    title: string;
  } | null>(null);

  const reset = useCallback(() => {
    setPrepareResponse(null);
    setSlackDraft(null);
    setIsPreparing(false);
    setIsConfirming(false);
    setIsLoadingSlackDraft(false);
    setIsSendingSlack(false);
    setError(null);
    setCreatedTicket(null);
  }, []);

  const prepare = useCallback(async (body: BlockerEscalationPrepareRequest) => {
    setIsPreparing(true);
    setError(null);
    setPrepareResponse(null);
    setSlackDraft(null);
    setCreatedTicket(null);

    try {
      trackEvent(BLOCKER_ESCALATION_EVENTS.STARTED, {
        blockerId: body.blockerId,
        projectId: body.projectId,
        provider: body.provider,
      });
      const response = await window.collabute.blockerEscalation.prepare(body);
      setPrepareResponse(response);
      return response;
    } catch (prepareError) {
      const message =
        prepareError instanceof Error
          ? prepareError.message
          : "Failed to prepare blocker escalation";
      setError(
        prepareError instanceof Error
          ? prepareError.message
          : t("Failed to prepare blocker escalation")
      );
      trackEvent(BLOCKER_ESCALATION_EVENTS.FAILED, {
        stage: "prepare",
        message,
      });
      throw prepareError;
    } finally {
      setIsPreparing(false);
    }
  }, []);

  const confirmTicket = useCallback(
    async (modifications?: Record<string, unknown>) => {
      const pendingId = prepareResponse?.taskPreview.pendingId;
      if (!pendingId) {
        throw new Error(t("Missing pending ticket preview"));
      }

      setIsConfirming(true);
      setError(null);

      try {
        const response = await window.collabute.chat.confirmAction({
          pendingId,
          confirmed: true,
          modifications,
        });

        if (!response.success) {
          throw new Error(response.error ?? t("Failed to create ticket"));
        }

        const result = response.result ?? {};
        const ticket = extractCreatedTicketFromConfirmResult(
          result,
          prepareResponse.taskPreview.task.title
        );
        setCreatedTicket(ticket);
        trackEvent(BLOCKER_ESCALATION_EVENTS.TICKET_CONFIRMED, {
          ticketKey: ticket.key,
          sessionId: prepareResponse.sessionId,
        });
        return { ticket, result };
      } catch (confirmError) {
        const message =
          confirmError instanceof Error
            ? confirmError.message
            : "Failed to create ticket";
        setError(
          confirmError instanceof Error
            ? confirmError.message
            : t("Failed to create ticket")
        );
        trackEvent(BLOCKER_ESCALATION_EVENTS.FAILED, {
          stage: "confirm_ticket",
          message,
        });
        throw confirmError;
      } finally {
        setIsConfirming(false);
      }
    },
    [prepareResponse]
  );

  const loadSlackDraft = useCallback(
    async (ticket: { key: string; url?: string; title: string }) => {
      if (!prepareResponse?.sessionId) {
        throw new Error(t("Missing escalation session"));
      }

      setIsLoadingSlackDraft(true);
      setError(null);

      try {
        const response =
          await window.collabute.blockerEscalation.createSlackDraft({
            sessionId: prepareResponse.sessionId,
            body: {
              ticketKey: ticket.key,
              ticketUrl: ticket.url ?? ticket.key,
              ticketTitle: ticket.title,
              blockerTitle: prepareResponse.taskPreview.task.title,
              meetingTitle: prepareResponse.meetingContext?.title,
            },
          });
        setSlackDraft(response);
        return response;
      } catch (draftError) {
        const message =
          draftError instanceof Error
            ? draftError.message
            : "Failed to prepare Slack message";
        setError(
          draftError instanceof Error
            ? draftError.message
            : t("Failed to prepare Slack message")
        );
        trackEvent(BLOCKER_ESCALATION_EVENTS.FAILED, {
          stage: "slack_draft",
          message,
        });
        throw draftError;
      } finally {
        setIsLoadingSlackDraft(false);
      }
    },
    [prepareResponse]
  );

  const sendSlack = useCallback(
    async (message: string) => {
      if (!slackDraft?.slackSuggestionId) {
        throw new Error(t("Missing Slack suggestion"));
      }

      setIsSendingSlack(true);
      setError(null);

      try {
        if (message.trim() !== slackDraft.message.trim()) {
          await window.collabute.slack.suggestions.edit(
            slackDraft.slackSuggestionId,
            { message }
          );
        }

        await window.collabute.slack.suggestions.send(
          slackDraft.slackSuggestionId
        );
        trackEvent(BLOCKER_ESCALATION_EVENTS.SLACK_SENT, {
          sessionId: prepareResponse?.sessionId,
          suggestionId: slackDraft.slackSuggestionId,
        });
      } catch (sendError) {
        const messageText =
          sendError instanceof Error
            ? sendError.message
            : "Failed to send Slack message";
        setError(
          sendError instanceof Error
            ? sendError.message
            : t("Failed to send Slack message")
        );
        trackEvent(BLOCKER_ESCALATION_EVENTS.FAILED, {
          stage: "slack_send",
          message: messageText,
        });
        throw sendError;
      } finally {
        setIsSendingSlack(false);
      }
    },
    [prepareResponse?.sessionId, slackDraft]
  );

  const skipSlack = useCallback(() => {
    trackEvent(BLOCKER_ESCALATION_EVENTS.SLACK_SKIPPED, {
      sessionId: prepareResponse?.sessionId,
    });
  }, [prepareResponse?.sessionId]);

  return {
    prepareResponse,
    slackDraft,
    createdTicket,
    isPreparing,
    isConfirming,
    isLoadingSlackDraft,
    isSendingSlack,
    error,
    prepare,
    confirmTicket,
    loadSlackDraft,
    sendSlack,
    skipSlack,
    reset,
  };
}
