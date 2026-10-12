import { t } from "@renderer/lib/i18n";
import { useEffect, useState } from "react";
import type {
  LinearTeamMember,
  MeetingStatus,
  SuggestionModifications,
  SuggestionModifyResponse,
  TaskSuggestion,
} from "@shared/types";
import {
  useApproveSuggestion,
  useModifySuggestion,
  useRejectSuggestion,
  useSuggestions,
  useTransformSuggestion,
} from "@renderer/hooks";
import { useActiveTaskProvider } from "@renderer/features/tasks/hooks/use-active-task-provider";
import { trackTicketAction } from "@renderer/lib/analytics/helpers";
import { getTaskProviderDisplay } from "@renderer/features/tasks/lib/task-provider-display";
import { Button } from "@renderer/components/ui/button";
import { SuggestionCard } from "@renderer/features/tasks/components/suggestion-card";
import { shouldRenderMeetingTaskSuggestions } from "./meeting-task-suggestions-state";

interface MeetingTaskSuggestionsProps {
  meetingId: string;
  meetingStatus: MeetingStatus;
  teamMembers?: LinearTeamMember[];
  onViewTranscriptFocus?: (suggestion: TaskSuggestion) => void;
}

export function MeetingTaskSuggestions({
  meetingId,
  meetingStatus,
  teamMembers,
  onViewTranscriptFocus,
}: MeetingTaskSuggestionsProps) {
  const {
    data: suggestions = [],
    isError: suggestionsError,
    error: suggestionsErrorDetail,
    refetch: refetchSuggestions,
  } = useSuggestions(
    {
      status: "PENDING",
      meetingId,
    },
    {
      enabled:
        meetingStatus === "COMPLETED" || meetingStatus === "TRANSCRIPT_READY",
    }
  );
  const approveMutation = useApproveSuggestion();
  const modifyMutation = useModifySuggestion();
  const rejectMutation = useRejectSuggestion();
  const transformMutation = useTransformSuggestion();
  const { providerType: activeProviderType } = useActiveTaskProvider();
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [modifyingId, setModifyingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [approvedId, setApprovedId] = useState<string | null>(null);
  const [rejectedId, setRejectedId] = useState<string | null>(null);
  const [transformingId, setTransformingId] = useState<string | null>(null);

  useEffect(() => {
    if (
      approvedId &&
      !suggestions.some((suggestion) => suggestion.id === approvedId)
    ) {
      setApprovedId(null);
    }
    if (
      rejectedId &&
      !suggestions.some((suggestion) => suggestion.id === rejectedId)
    ) {
      setRejectedId(null);
    }
  }, [suggestions, approvedId, rejectedId]);

  const handleApprove = async (
    id: string,
    modifications?: SuggestionModifications
  ) => {
    setApprovingId(id);
    setApprovedId(null);
    const suggestion = suggestions.find((candidate) => candidate.id === id);
    const resolvedProvider = suggestion?.providerType || activeProviderType;

    try {
      const result = await approveMutation.mutateAsync({
        suggestionId: id,
        modifications,
        providerType: resolvedProvider,
      });
      if (!result.result.success) {
        throw new Error(result.result.error || t("Failed to create task"));
      }
      setApprovedId(id);
      if (result?.result?.externalTaskId) {
        const providerInfo = getTaskProviderDisplay(resolvedProvider);
        trackTicketAction(providerInfo.createdAction, {
          ticketId: result.result.externalTaskId,
          suggestionId: id,
          meetingId: suggestion?.sourceMeetingId ?? undefined,
          integrationType: providerInfo.analyticsKey,
        });
      }
    } finally {
      setApprovingId(null);
    }
  };

  const handleModify = async (
    id: string,
    prompt: string
  ): Promise<SuggestionModifyResponse> => {
    setModifyingId(id);
    try {
      const result = await modifyMutation.mutateAsync({
        suggestionId: id,
        prompt,
      });
      if (!result.success) {
        throw new Error(result.error || t("Failed to update suggestion"));
      }

      // A clarification is a valid outcome with no updated suggestion.
      if (!result.clarification && !result.suggestion) {
        throw new Error("Updated suggestion payload missing");
      }

      return result;
    } finally {
      setModifyingId(null);
    }
  };

  const handleReject = async (id: string) => {
    setRejectingId(id);
    setRejectedId(null);
    try {
      const result = await rejectMutation.mutateAsync(id);
      if (!result.success) {
        throw new Error(result.error || t("Failed to reject suggestion"));
      }
      setRejectedId(id);
    } finally {
      setRejectingId(null);
    }
  };

  const handleTransformToUpdate = async (
    suggestionId: string,
    targetExternalTaskKey: string
  ) => {
    setTransformingId(suggestionId);
    try {
      await transformMutation.mutateAsync({
        suggestionId,
        targetExternalTaskKey,
      });
    } finally {
      setTransformingId(null);
    }
  };

  if (
    (meetingStatus === "COMPLETED" || meetingStatus === "TRANSCRIPT_READY") &&
    suggestionsError &&
    suggestions.length === 0
  ) {
    return (
      <section className="space-y-4 border-t border-border pt-7">
        <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-4">
          <h3 className="text-sm font-medium text-foreground">
            {t("Failed to load suggested tasks")}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {suggestionsErrorDetail instanceof Error
              ? suggestionsErrorDetail.message
              : t("Please try again.")}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetchSuggestions()}
            className="mt-3"
          >
            {t("Retry")}
          </Button>
        </div>
      </section>
    );
  }

  if (!shouldRenderMeetingTaskSuggestions(meetingStatus, suggestions.length)) {
    return null;
  }

  return (
    <section className="space-y-4 border-t border-border pt-7">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2.5">
            <h3 className="text-eyebrow text-foreground">{t("Follow-ups")}</h3>
            <span className="font-mono text-caption text-muted-foreground">
              {suggestions.length}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {t(
              "Tasks drafted from what was said. Approve the ones that are right."
            )}
          </p>
        </div>
        <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-accent/12 px-2 text-micro font-medium uppercase tracking-[0.08em] text-lavender">
          {t("Drafted by Collabute")}
        </span>
      </div>

      <div className="space-y-3">
        {suggestions.map((suggestion) => (
          <SuggestionCard
            key={suggestion.id}
            suggestion={suggestion}
            teamMembers={teamMembers}
            onViewSource={() => onViewTranscriptFocus?.(suggestion)}
            onApprove={handleApprove}
            onModify={handleModify}
            onReject={handleReject}
            onTransformToUpdate={handleTransformToUpdate}
            isApproving={approvingId === suggestion.id}
            isModifying={modifyingId === suggestion.id}
            isRejecting={rejectingId === suggestion.id}
            isApproved={approvedId === suggestion.id}
            isRejected={rejectedId === suggestion.id}
            isTransforming={transformingId === suggestion.id}
          />
        ))}
      </div>
    </section>
  );
}
