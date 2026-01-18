import { useState } from "react";
import {
  Sparkle,
  ListChecks,
  ArrowsClockwise,
  CheckCircle,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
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
} from "../../hooks/use-external-task-queries";
import type { NormalizedTaskStatus } from "../../../shared/types";

type TabId = "suggestions" | "tasks";
type TaskFilter = "all" | NormalizedTaskStatus;

const TABS: { id: TabId; label: string; icon: typeof Sparkle }[] = [
  { id: "suggestions", label: "Suggestions", icon: Sparkle },
  { id: "tasks", label: "Tasks", icon: ListChecks },
];

const TASK_FILTERS: { value: TaskFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "BACKLOG", label: "Backlog" },
  { value: "TODO", label: "To Do" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "IN_REVIEW", label: "In Review" },
  { value: "DONE", label: "Done" },
];

export function TasksView() {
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

  // Tasks
  const { data: tasks = [], isLoading: tasksLoading } = useExternalTasks(
    taskFilter !== "all" ? { status: taskFilter } : undefined
  );
  const syncTasks = useSyncExternalTasks();
  const { data: linearStatus } = useLinearStatus();

  const handleApprove = async (id: string) => {
    setApprovingId(id);
    try {
      await approveMutation.mutateAsync(id);
    } finally {
      setApprovingId(null);
    }
  };

  const handleReject = async (id: string) => {
    setRejectingId(id);
    try {
      await rejectMutation.mutateAsync(id);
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
    syncTasks.mutate();
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header with tabs */}
      <div className="border-b border-border">
        <div className="flex items-center justify-between px-6 py-3">
          <div className="flex items-center gap-1">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors",
                  activeTab === tab.id
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-muted"
                )}
              >
                <tab.icon size={16} weight={activeTab === tab.id ? "fill" : "regular"} />
                {tab.label}
                {tab.id === "suggestions" && pendingCount > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 text-[10px] rounded-full bg-primary text-primary-foreground">
                    {pendingCount}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Actions */}
          {activeTab === "tasks" && linearStatus?.connected && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleSync}
              disabled={syncTasks.isPending}
              className="gap-1.5"
            >
              <ArrowsClockwise
                size={14}
                className={cn(syncTasks.isPending && "animate-spin")}
              />
              Sync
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
                    ? "bg-neutral-700 text-white"
                    : "text-neutral-400 hover:bg-neutral-800"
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
              <EmptyState
                icon={Sparkle}
                title="No pending suggestions"
                description="AI suggestions from your meetings will appear here for review"
              />
            ) : (
              suggestions.map((suggestion) => (
                <SuggestionCard
                  key={suggestion.id}
                  suggestion={suggestion}
                  onApprove={handleApprove}
                  onReject={handleReject}
                  onTransformToUpdate={handleTransformToUpdate}
                  isApproving={approvingId === suggestion.id}
                  isRejecting={rejectingId === suggestion.id}
                  isTransforming={transformingId === suggestion.id}
                />
              ))
            )
          ) : tasksLoading ? (
            <LoadingState message="Loading tasks..." />
          ) : !linearStatus?.connected ? (
            <NotConnectedState />
          ) : Array.isArray(tasks) && tasks.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title="No tasks found"
              description={
                taskFilter !== "all"
                  ? `No ${taskFilter.toLowerCase().replace("_", " ")} tasks`
                  : "Tasks from Linear will appear here after syncing"
              }
            />
          ) : (
            Array.isArray(tasks) &&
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
      <ArrowsClockwise size={24} className="text-muted-foreground animate-spin" />
      <p className="text-sm text-muted-foreground mt-3">{message}</p>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Sparkle;
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16">
      <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-3">
        <Icon size={24} className="text-muted-foreground" />
      </div>
      <h3 className="text-sm font-medium text-foreground">{title}</h3>
      <p className="text-xs text-muted-foreground text-center mt-1 max-w-sm">
        {description}
      </p>
    </div>
  );
}

function NotConnectedState() {
  return (
    <div className="flex flex-col items-center justify-center py-16">
      <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-3">
        <ListChecks size={24} className="text-muted-foreground" />
      </div>
      <h3 className="text-sm font-medium text-foreground">Connect Linear</h3>
      <p className="text-xs text-muted-foreground text-center mt-1 max-w-sm">
        Connect your Linear workspace in Settings to sync and view your tasks
      </p>
      <Button variant="default" size="sm" className="mt-4 gap-1.5">
        <CheckCircle size={14} weight="fill" />
        Go to Settings
      </Button>
    </div>
  );
}
