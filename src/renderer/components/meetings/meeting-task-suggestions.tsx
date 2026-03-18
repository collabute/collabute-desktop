import { useEffect, useState } from "react";
import { ListChecksIcon } from "@phosphor-icons/react";
import type { MeetingStatus } from "../../../shared/types";
import {
  useApproveSuggestion,
  useRejectSuggestion,
  useSuggestions,
  useTransformSuggestion,
} from "../../hooks";
import { trackTicketAction } from "../../lib/analytics/helpers";
import { Badge } from "../ui/badge";
import { SuggestionCard } from "../tasks/suggestion-card";
import { shouldRenderMeetingTaskSuggestions } from "./meeting-task-suggestions-state";

interface MeetingTaskSuggestionsProps {
  meetingId: string;
  meetingStatus: MeetingStatus;
}

export function MeetingTaskSuggestions({
  meetingId,
  meetingStatus,
}: MeetingTaskSuggestionsProps) {
  const { data: suggestions = [] } = useSuggestions(
    {
      status: "PENDING",
      meetingId,
    },
    {
      enabled: meetingStatus === "COMPLETED",
    }
  );
  const approveMutation = useApproveSuggestion();
  const rejectMutation = useRejectSuggestion();
  const transformMutation = useTransformSuggestion();
  const [approvingId, setApprovingId] = useState<string | null>(null);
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

  if (!shouldRenderMeetingTaskSuggestions(meetingStatus, suggestions.length)) {
    return null;
  }

  const handleApprove = async (id: string) => {
    setApprovingId(id);
    setApprovedId(null);
    const suggestion = suggestions.find((candidate) => candidate.id === id);

    try {
      const result = await approveMutation.mutateAsync(id);
      setApprovedId(id);
      if (result?.result?.externalTaskId) {
        trackTicketAction("CREATED_LINEAR", {
          ticketId: result.result.externalTaskId,
          suggestionId: id,
          meetingId: suggestion?.sourceMeetingId ?? undefined,
          integrationType: "linear",
        });
      }
    } finally {
      setApprovingId(null);
    }
  };

  const handleReject = async (id: string) => {
    setRejectingId(id);
    setRejectedId(null);
    try {
      await rejectMutation.mutateAsync(id);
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

  return (
    <section className="space-y-3 border-t border-border/60 pt-5">
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <ListChecksIcon size={16} weight="fill" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-foreground">
            Suggested tasks
          </h3>
          <p className="text-xs text-muted-foreground">
            Action items extracted from this meeting.
          </p>
        </div>
        <Badge variant="outline" className="ml-auto shrink-0 text-xs">
          {suggestions.length}
        </Badge>
      </div>

      <div className="space-y-3">
        {suggestions.map((suggestion) => (
          <SuggestionCard
            key={suggestion.id}
            suggestion={suggestion}
            onApprove={handleApprove}
            onReject={handleReject}
            onTransformToUpdate={handleTransformToUpdate}
            isApproving={approvingId === suggestion.id}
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
