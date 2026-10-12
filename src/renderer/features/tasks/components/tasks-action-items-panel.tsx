import { formatNumber, t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon, RotateClockwiseIcon } from "@hugeicons/core-free-icons";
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
    <div className="relative rounded-lg border border-border/70 bg-muted/20 px-4 py-3 pe-10 text-sm text-muted-foreground">
      <button
        type="button"
        onClick={onDismiss}
        className="absolute end-2 top-2 flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
        aria-label={t("Dismiss connector reminder")}
      >
        <HugeiconsIcon icon={Cancel01Icon} size={14} />
      </button>
      {t(
        "Your organization sends approved action items to {provider}. Connect {provider} in Settings to sync them there instead of Collabute.",
        { provider: destinationLabel }
      )}
      {onSettingsClick ? (
        <button
          type="button"
          onClick={onSettingsClick}
          className="ms-1 font-medium text-foreground underline underline-offset-2 hover:no-underline"
        >
          {t("Open connectors")}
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
  const [integrationBannerStorageKey, setIntegrationBannerStorageKey] =
    useState(() => getIntegrationBannerStorageKey(null));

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
          new Date(right.createdAt).getTime() -
          new Date(left.createdAt).getTime()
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
        throw new Error(result.result.error || t("Failed to create task"));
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
        throw new Error(result.error || t("Failed to update suggestion"));
      }

      if (!result.clarification && !result.suggestion) {
        throw new Error(t("Updated suggestion payload missing"));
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

  if (isLoading && suggestions.length === 0) {
    return (
      <div aria-label={t("Loading action items")} className="space-y-3">
        {[0, 1, 2].map((row) => (
          <div
            key={row}
            className="space-y-2.5 rounded-[16px] border border-border bg-card p-4"
          >
            <span className="block h-3 w-1/2 rounded-full ui-skeleton" />
            <span className="block h-2.5 w-4/5 rounded-full ui-skeleton" />
            <span className="block h-2.5 w-1/4 rounded-full ui-skeleton" />
          </div>
        ))}
      </div>
    );
  }

  if (isError && suggestions.length === 0) {
    return (
      <div className="flex flex-col items-center px-6 py-20 text-center">
        <p className="font-display text-[26px] leading-tight tracking-[-0.02em] text-foreground">
          {t("Couldn't load action items.")}
        </p>
        <p className="mt-2 max-w-sm text-small leading-5 text-muted-foreground">
          {error instanceof Error ? error.message : t("Please try again.")}
        </p>
        <button
          type="button"
          onClick={() => refetch()}
          className="mt-5 inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-4 text-[12.5px] font-medium text-foreground transition-colors hover:border-foreground/25"
        >
          <HugeiconsIcon icon={RotateClockwiseIcon} size={13} />
          {t("Try again")}
        </button>
      </div>
    );
  }

  if (sortedSuggestions.length === 0) {
    return (
      <div className="flex flex-col items-center px-6 py-20 text-center">
        <p className="font-display text-[26px] leading-tight tracking-[-0.02em] text-foreground">
          {t("All caught")} <em className="font-light">{t("up.")}</em>
        </p>
        <p className="mt-2 max-w-sm text-small leading-5 text-muted-foreground">
          {t(
            "When a meeting or thread turns up something to do, it lands here for you to approve."
          )}
        </p>
      </div>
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

      <div className="flex items-center justify-between gap-3 px-1">
        <p className="flex items-baseline gap-2.5" aria-live="polite">
          <span className="text-eyebrow text-foreground">{t("To review")}</span>
          <span className="font-mono text-caption text-muted-foreground">
            {formatNumber(sortedSuggestions.length)}
          </span>
        </p>
        <span className="inline-flex h-5 items-center rounded-full bg-accent/12 px-2 text-micro font-medium uppercase tracking-[0.08em] text-lavender">
          {t("Drafted by Collabute")}
        </span>
      </div>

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
