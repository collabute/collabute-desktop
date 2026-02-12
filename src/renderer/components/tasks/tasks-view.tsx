import { useMemo, useState } from "react";
import {
  SparkleIcon,
  ListChecksIcon,
  ArrowsClockwiseIcon,
  CheckCircleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Tabs, type TabItem } from "../ui/tabs";
import { EmptyState } from "../ui/empty-state";
import { SuggestionCard } from "./suggestion-card";
import { ExternalTaskCard } from "./external-task-card";
import {
  usePendingSuggestions,
  usePendingSuggestionCount,
  useApproveSuggestion,
  useRejectSuggestion,
  useTransformSuggestion,
} from "../../hooks/use-suggestion-queries";
import {
  useExternalTasks,
  useSyncExternalTasks,
  useLinearStatus,
  useExternalTasksSyncStatus,
} from "../../hooks/use-external-task-queries";
import { TasksSyncingSkeleton } from "./task-card-skeleton";
import type { NormalizedTaskStatus, TriageTier, TaskSuggestion } from "../../../shared/types";
import { trackTicketAction } from "../../lib/analytics/helpers";
import { toast } from "../../lib/toast";

type TabId = "suggestions" | "tasks";
type TaskFilter = "all" | NormalizedTaskStatus;

const TASK_FILTERS: { value: TaskFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "BACKLOG", label: "Backlog" },
  { value: "TODO", label: "To Do" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "IN_REVIEW", label: "In Review" },
  { value: "DONE", label: "Done" },
];

type TasksViewProps = {
  onSettingsClick?: (tab?: "profile" | "integrations" | "team" | "organization" | "about") => void;
};

export function TasksView({ onSettingsClick }: TasksViewProps) {
  const [activeTab, setActiveTab] = useState<TabId>("suggestions");
  const [taskFilter, setTaskFilter] = useState<TaskFilter>("all");
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [transformingId, setTransformingId] = useState<string | null>(null);

  // Suggestions
  const { data: suggestions = [], isLoading: suggestionsLoading } =
    usePendingSuggestions();
  const { data: pendingCount = 0 } = usePendingSuggestionCount();
  const approveMutation = useApproveSuggestion();
  const rejectMutation = useRejectSuggestion();
  const transformMutation = useTransformSuggestion();

  // Linear status first — used to skip tasks fetch when not connected
  const { data: linearStatus, isLoading: linearStatusLoading } = useLinearStatus();
  const isLinearConnected = linearStatus?.connected ?? false;

  // Tasks — only fetch when Linear is connected (avoids slow timeout when not connected)
  const {
    data: tasks = [],
    isLoading: tasksLoading,
    isError: tasksError,
    error: tasksErrorDetail,
    refetch: refetchTasks,
  } = useExternalTasks(
    taskFilter !== "all" ? { status: taskFilter } : undefined,
    isLinearConnected
  );
  const syncTasks = useSyncExternalTasks();
  const { data: syncStatus } = useExternalTasksSyncStatus(
    linearStatus?.connected ?? false,
  );
  const isSyncing = syncTasks.isPending || (syncStatus?.inProgress ?? false);

  const handleApprove = async (id: string) => {
    setApprovingId(id);
    const suggestion = suggestions.find((s) => s.id === id);
    try {
      const result = await approveMutation.mutateAsync(id);
      toast.success("Task created");
      // Track ticket creation after successful approval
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
    const _suggestion = suggestions.find((s) => s.id === id);
    try {
      await rejectMutation.mutateAsync(id);
      toast.success("Suggestion dismissed");
      // Tracking already done in SuggestionCard onClick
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

  const handleSync = () => {
    syncTasks.mutate(undefined, {
      onSuccess: () => toast.success("Tasks synced"),
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Sync failed"),
    });
  };

  const tabs = useMemo<TabItem<TabId>[]>(
    () => [
      {
        id: "suggestions",
        label: "Suggestions",
        icon: <SparkleIcon size={16} weight="regular" />,
        badge: pendingCount > 0 ? pendingCount : undefined,
      },
      {
        id: "tasks",
        label: "Tasks",
        icon: <ListChecksIcon size={16} weight="regular" />,
      },
    ],
    [pendingCount]
  );

  return (
    <div className="flex flex-col h-full">
      {/* Header with tabs */}
      <div className="border-b border-border">
        <div className="flex items-center justify-between px-6 py-3">
          <Tabs
            tabs={tabs}
            activeTab={activeTab}
            onChange={setActiveTab}
            ariaLabel="Tasks sections"
          />

          {/* Actions */}
          {activeTab === "tasks" && linearStatus?.connected && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleSync}
              disabled={isSyncing}
              className="gap-1.5"
            >
              <ArrowsClockwiseIcon
                size={14}
                className={cn(isSyncing && "animate-spin")}
              />
              {isSyncing ? "Syncing..." : "Sync"}
            </Button>
          )}
        </div>

        {/* Task filters (only for tasks tab) */}
        {activeTab === "tasks" && (
          <div className="flex items-center gap-1 px-6 pb-3">
            {TASK_FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => setTaskFilter(filter.value)}
                className={cn(
                  "px-3 py-1 text-xs rounded-full transition-colors",
                  taskFilter === filter.value
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted"
                )}
              >
                {filter.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-2xl mx-auto space-y-3">
          {activeTab === "suggestions" ? (
            suggestionsLoading ? (
              <LoadingState message="Loading suggestions..." />
            ) : suggestions.length === 0 ? (
              <TasksEmptyState
                icon={SparkleIcon}
                title="No pending suggestions"
                description="AI suggestions from your meetings will appear here for review"
              />
            ) : (
              <TriagedSuggestionsList
                suggestions={suggestions}
                onApprove={handleApprove}
                onReject={handleReject}
                onTransformToUpdate={handleTransformToUpdate}
                approvingId={approvingId}
                rejectingId={rejectingId}
                transformingId={transformingId}
              />
            )
          ) : !isLinearConnected ? (
            linearStatusLoading ? (
              <LoadingState message="Checking Linear connection..." />
            ) : (
              <NotConnectedState onSettingsClick={onSettingsClick} />
            )
          ) : tasksLoading ? (
            isSyncing ? (
              <TasksSyncingSkeleton />
            ) : (
              <LoadingState message="Loading tasks..." />
            )
          ) : tasksError ? (
            <TasksErrorState
              message={tasksErrorDetail instanceof Error ? tasksErrorDetail.message : "Failed to load tasks"}
              onRetry={() => refetchTasks()}
            />
          ) : tasks.length === 0 ? (
            isSyncing ? (
              <TasksSyncingSkeleton />
            ) : (
              <TasksEmptyState
                icon={ListChecksIcon}
                title="No tasks found"
                description={
                  taskFilter !== "all"
                    ? `No ${taskFilter.toLowerCase().replace("_", " ")} tasks`
                    : "Tasks from Linear will appear here after syncing"
                }
              />
            )
          ) : (
            tasks.map((task) => (
              <ExternalTaskCard key={task.id} task={task} />
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function LoadingState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16">
      <ArrowsClockwiseIcon size={24} className="text-muted-foreground animate-spin" />
      <p className="text-sm text-muted-foreground mt-3">{message}</p>
    </div>
  );
}

function TasksEmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof SparkleIcon;
  title: string;
  description: string;
}) {
  return (
    <EmptyState
      icon={Icon}
      title={title}
      description={description}
    />
  );
}

const TRIAGE_TIERS: { tier: TriageTier; label: string; color: string }[] = [
  { tier: "critical", label: "Critical", color: "text-red-400" },
  { tier: "should-do", label: "Should Do", color: "text-amber-400" },
  { tier: "nice-to-have", label: "Nice to Have", color: "text-muted-foreground" },
];

function TriagedSuggestionsList({
  suggestions,
  onApprove,
  onReject,
  onTransformToUpdate,
  approvingId,
  rejectingId,
  transformingId,
}: {
  suggestions: TaskSuggestion[];
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onTransformToUpdate: (id: string, key: string) => void;
  approvingId: string | null;
  rejectingId: string | null;
  transformingId: string | null;
}) {
  // Check if any suggestions have triage data
  const hasTriageData = suggestions.some((s) => s.triageTier);

  if (!hasTriageData) {
    // Render flat list if no triage data available yet
    return (
      <>
        {suggestions.map((suggestion) => (
          <SuggestionCard
            key={suggestion.id}
            suggestion={suggestion}
            onApprove={onApprove}
            onReject={onReject}
            onTransformToUpdate={onTransformToUpdate}
            isApproving={approvingId === suggestion.id}
            isRejecting={rejectingId === suggestion.id}
            isTransforming={transformingId === suggestion.id}
          />
        ))}
      </>
    );
  }

  // Group by triage tier
  const grouped = new Map<TriageTier | "untriaged", TaskSuggestion[]>();
  for (const s of suggestions) {
    const key = s.triageTier ?? "untriaged";
    const group = grouped.get(key) ?? [];
    group.push(s);
    grouped.set(key, group);
  }

  return (
    <>
      {TRIAGE_TIERS.map(({ tier, label, color }) => {
        const group = grouped.get(tier);
        if (!group?.length) return null;

        return (
          <div key={tier} className="space-y-2">
            <div className="flex items-center gap-2 pt-2 pb-1">
              <span className={cn("text-xs font-semibold uppercase tracking-wider", color)}>
                {label}
              </span>
              <span className="text-[10px] text-muted-foreground">
                ({group.length})
              </span>
            </div>
            {group.map((suggestion) => (
              <SuggestionCard
                key={suggestion.id}
                suggestion={suggestion}
                onApprove={onApprove}
                onReject={onReject}
                onTransformToUpdate={onTransformToUpdate}
                isApproving={approvingId === suggestion.id}
                isRejecting={rejectingId === suggestion.id}
                isTransforming={transformingId === suggestion.id}
              />
            ))}
          </div>
        );
      })}

      {/* Untriaged suggestions at the bottom */}
      {grouped.get("untriaged")?.map((suggestion) => (
        <SuggestionCard
          key={suggestion.id}
          suggestion={suggestion}
          onApprove={onApprove}
          onReject={onReject}
          onTransformToUpdate={onTransformToUpdate}
          isApproving={approvingId === suggestion.id}
          isRejecting={rejectingId === suggestion.id}
          isTransforming={transformingId === suggestion.id}
        />
      ))}
    </>
  );
}

function TasksErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16">
      <div className="w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center mb-3">
        <WarningCircleIcon size={24} className="text-destructive" />
      </div>
      <h3 className="text-sm font-medium text-foreground">Failed to load tasks</h3>
      <p className="text-xs text-muted-foreground text-center mt-1 max-w-sm">
        {message}
      </p>
      <Button variant="outline" size="sm" onClick={onRetry} className="mt-4 gap-1.5">
        <ArrowsClockwiseIcon size={14} />
        Retry
      </Button>
    </div>
  );
}

function NotConnectedState({
  onSettingsClick,
}: {
  onSettingsClick?: (tab?: "profile" | "integrations" | "team" | "organization" | "about") => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16">
      <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-3">
        <ListChecksIcon size={24} className="text-muted-foreground" />
      </div>
      <h3 className="text-sm font-medium text-foreground">Connect Linear</h3>
      <p className="text-xs text-muted-foreground text-center mt-1 max-w-sm">
        Connect your Linear workspace in Settings to sync and view your tasks
      </p>
      <Button
        variant="default"
        size="sm"
        className="mt-4 gap-1.5"
        onClick={() => onSettingsClick?.("integrations")}
      >
        <CheckCircleIcon size={14} weight="fill" />
        Go to Settings
      </Button>
    </div>
  );
}
