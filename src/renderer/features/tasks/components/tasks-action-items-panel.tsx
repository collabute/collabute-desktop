import { HugeiconsIcon, SpinnerIcon } from "@renderer/lib/hugeicons";
import {
  Cancel01Icon,
  CheckmarkCircle01Icon,
  NineCircleIcon,
  RotateClockwiseIcon,
} from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useState } from "react";
import type {
  SuggestionModifications,
  SuggestionModifyResponse,
  TaskSuggestion,
} from "@shared/types";
import {
  useApproveSuggestion,
  useModifySuggestion,
  useRejectSuggestion,
  usePendingSuggestions,
  useTransformSuggestion,
} from "@renderer/features/tasks/hooks/use-suggestion-queries";
import { useActiveTaskProvider } from "@renderer/features/tasks/hooks/use-active-task-provider";
import { trackTicketAction } from "@renderer/lib/analytics/helpers";
import { getTaskProviderDisplay } from "@renderer/features/tasks/lib/task-provider-display";
import { Button } from "@renderer/components/ui/button";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { SuggestionCard } from "./suggestion-card";

type TasksActionItemsPanelProps = {
  onOpenMeetingSource?: (suggestion: TaskSuggestion) => void;
  onSettingsClick?: () => void;
};

function getIntegrationBannerStorageKey(userId: string | null | undefined) {
  return `tasks-integration-banner-dismissed:${userId ?? "anonymous"}`;
}

function TasksIntegrationBanner({
  taskDestination,
  onSettingsClick,
  onDismiss,
}: {
  taskDestination: "LINEAR" | "JIRA";
  onSettingsClick?: () => void;
  onDismiss: () => void;
}) {
  const destinationLabel = getTaskProviderDisplay(taskDestination).name;

  return (
    <div className="relative rounded-lg border border-border/70 bg-muted/20 px-4 py-3 pr-10 text-sm text-muted-foreground">
      <button
        type="button"
        onClick={onDismiss}
        className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
        aria-label="Dismiss integration reminder"
      >
        <HugeiconsIcon icon={Cancel01Icon} size={14} />
      </button>
      Your organization sends approved action items to {destinationLabel}. Connect{" "}
      {destinationLabel} in Settings to sync them there instead of Collabute.
      {onSettingsClick ? (
        <button
          type="button"
          onClick={onSettingsClick}
          className="ml-1 font-medium text-foreground underline underline-offset-2 hover:no-underline"
        >
          Open integrations
        </button>
      ) : null}
    </div>
  );
}

export function TasksActionItemsPanel({
  onOpenMeetingSource,
  onSettingsClick,
}: TasksActionItemsPanelProps) {
  const {
    data: suggestions = [],
    isLoading,
    isError,
    error,
    refetch,
  } = usePendingSuggestions();
  const approveMutation = useApproveSuggestion();
  const modifyMutation = useModifySuggestion();
  const rejectMutation = useRejectSuggestion();
  const transformMutation = useTransformSuggestion();
  const {
    providerType: activeProviderType,
    needsExternalIntegration,
    taskDestination,
  } = useActiveTaskProvider();
  const [integrationBannerDismissed, setIntegrationBannerDismissed] =
    useState(false);
  const [integrationBannerStorageKey, setIntegrationBannerStorageKey] = useState(
    () => getIntegrationBannerStorageKey(null)
  );

  useEffect(() => {
    let cancelled = false;

    void window.collabute.auth.getUser().then((user) => {
      if (cancelled) return;
      const storageKey = getIntegrationBannerStorageKey(user?.id);
      setIntegrationBannerStorageKey(storageKey);
      setIntegrationBannerDismissed(
        localStorage.getItem(storageKey) === "true"
      );
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const dismissIntegrationBanner = () => {
    localStorage.setItem(integrationBannerStorageKey, "true");
    setIntegrationBannerDismissed(true);
  };

  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [modifyingId, setModifyingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [approvedId, setApprovedId] = useState<string | null>(null);
  const [rejectedId, setRejectedId] = useState<string | null>(null);
  const [transformingId, setTransformingId] = useState<string | null>(null);

  const sortedSuggestions = useMemo(
    () =>
      [...suggestions].sort(
        (left, right) =>
          new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
      ),
    [suggestions]
  );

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
      if (result.result.externalTaskId) {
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

  if (isLoading && suggestions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <SpinnerIcon size={24} className="animate-spin text-muted-foreground" />
        <p className="mt-3 text-base text-muted-foreground">
          Loading action items...
        </p>
      </div>
    );
  }

  if (isError && suggestions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
          <HugeiconsIcon
            icon={NineCircleIcon}
            size={24}
            className="text-destructive"
          />
        </div>
        <h3 className="text-base font-medium text-foreground">
          Failed to load action items
        </h3>
        <p className="mt-1 max-w-sm text-center text-sm text-muted-foreground">
          {error instanceof Error ? error.message : "Please try again."}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          className="mt-4 gap-1.5"
        >
          <HugeiconsIcon icon={RotateClockwiseIcon} size={14} />
          Retry
        </Button>
      </div>
    );
  }

  if (sortedSuggestions.length === 0) {
    return (
      <EmptyState
        icon={CheckmarkCircle01Icon}
        title="No action items"
        description="Action items extracted from meetings and context will appear here for review."
      />
    );
  }

  return (
    <div className="space-y-4">
      {needsExternalIntegration &&
      (taskDestination === "LINEAR" || taskDestination === "JIRA") &&
      !integrationBannerDismissed ? (
        <TasksIntegrationBanner
          taskDestination={taskDestination}
          onSettingsClick={onSettingsClick}
          onDismiss={dismissIntegrationBanner}
        />
      ) : null}

      <p className="text-xs text-muted-foreground" aria-live="polite">
        {sortedSuggestions.length} action item
        {sortedSuggestions.length === 1 ? "" : "s"} to review
      </p>

      <div className="space-y-3">
        {sortedSuggestions.map((suggestion) => (
          <SuggestionCard
            key={suggestion.id}
            suggestion={suggestion}
            onViewSource={
              suggestion.sourceMeetingId && onOpenMeetingSource
                ? () => onOpenMeetingSource(suggestion)
                : undefined
            }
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
    </div>
  );
}
