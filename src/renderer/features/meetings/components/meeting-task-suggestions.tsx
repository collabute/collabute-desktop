import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CheckmarkCircle01Icon } from "@hugeicons/core-free-icons";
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
import { Badge } from "@renderer/components/ui/badge";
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
        throw new Error(result.result.error || "Failed to create task");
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
        throw new Error(result.error || "Failed to update suggestion");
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
        throw new Error(result.error || "Failed to reject suggestion");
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
      <section className="space-y-3 border-t border-border/60 pt-5">
        <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-4">
          <h3 className="text-sm font-medium text-foreground">
            Failed to load suggested tasks
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {suggestionsErrorDetail instanceof Error
              ? suggestionsErrorDetail.message
              : "Please try again."}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetchSuggestions()}
            className="mt-3"
          >
            Retry
          </Button>
        </div>
      </section>
    );
  }

  if (!shouldRenderMeetingTaskSuggestions(meetingStatus, suggestions.length)) {
    return null;
  }

  return (
    <section className="space-y-3 border-t border-border/60 pt-5">
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <HugeiconsIcon icon={CheckmarkCircle01Icon} size={24} weight="fill" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-foreground">
            Suggested tasks
          </h3>
          <p className="text-xs text-muted-foreground">
            Action items extracted from this meeting.
          </p>
        </div>
        <Badge
          variant="outline"
          className="ml-auto h-5 shrink-0 rounded border-border/70 bg-muted/35 px-2 py-0 text-[10px] font-medium text-muted-foreground"
        >
          {suggestions.length}
        </Badge>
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
