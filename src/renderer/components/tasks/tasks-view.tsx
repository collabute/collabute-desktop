import { HugeiconsIcon, SpinnerIcon } from "@renderer/lib/hugeicons";
import {
  CheckListIcon,
  CheckmarkCircle01Icon,
  NineCircleIcon,
  RotateClockwiseIcon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Tabs, type TabItem } from "../ui/tabs";
import { EmptyState } from "../ui/empty-state";
import { SuggestionCard } from "./suggestion-card";
import {
  usePendingSuggestions,
  usePendingSuggestionCount,
  useApproveSuggestion,
  useModifySuggestion,
  useRejectSuggestion,
  useTransformSuggestion,
} from "../../hooks/use-suggestion-queries";
import {
  useExternalTasks,
  useSyncExternalTasks,
  useLinearStatus,
  useLinearTeamMembers,
  useExternalTasksSyncStatus,
} from "../../hooks/use-external-task-queries";
import { useJiraStatus, useJiraTeamMembers } from "../../hooks/use-jira-queries";
import { TasksSyncingSkeleton } from "./task-card-skeleton";
import type {
  ExternalTask,
  LinearTeamMember,
  NormalizedTaskPriority,
  NormalizedTaskStatus,
  SuggestionModifications,
  TaskProviderType,
  TaskSuggestion,
  TriageTier,
} from "../../../shared/types";
import { trackTicketAction } from "../../lib/analytics/helpers";
import { toast } from "../../lib/toast";
import {
  ActiveFilterPills,
  SuggestionsTabControls,
  TasksTabControls,
} from "./task-list-controls";
import { GroupedTaskList } from "./grouped-task-list";
import {
  applySuggestionFiltersAndSort,
  applyTaskFiltersAndSort,
  buildSuggestionAssigneeOptions,
  buildTaskAssigneeOptions,
  type SuggestionAdvancedFilters,
  type SuggestionSortOption,
  type SuggestionTierFilter,
  type TaskAdvancedFilters,
  type TaskSortOption,
} from "./tasks-listing";

type TabId = "suggestions" | "tasks";
const LINEAR_RECONNECT_ERROR_CODE = "[LINEAR_RECONNECT_REQUIRED]";
const LINEAR_RECONNECT_MESSAGE =
  "Linear access expired. Reconnect Linear in Integrations.";
const JIRA_RECONNECT_ERROR_CODE = "[JIRA_RECONNECT_REQUIRED]";
const JIRA_RECONNECT_MESSAGE =
  "Jira access expired. Reconnect Jira in Integrations.";

const EMPTY_TASK_ADVANCED_FILTERS: TaskAdvancedFilters = {
  priorities: [],
  assignees: [],
};

const EMPTY_SUGGESTION_ADVANCED_FILTERS: SuggestionAdvancedFilters = {
  priorities: [],
  assignees: [],
  triageTiers: [],
};

const PRIORITY_LABELS: Record<NormalizedTaskPriority, string> = {
  URGENT: "Urgent",
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
  NONE: "None",
};

const TIER_LABELS: Record<SuggestionTierFilter, string> = {
  critical: "Critical",
  "should-do": "Should Do",
  "nice-to-have": "Nice to Have",
  untriaged: "Untriaged",
};

type TasksViewProps = {
  onSettingsClick?: (
    tab?:
      | "profile"
      | "integrations"
      | "mcp"
      | "team"
      | "refer"
      | "billing"
      | "organization"
      | "about"
  ) => void;
  onSelectTask?: (taskId: string) => void;
};

export function TasksView({ onSettingsClick, onSelectTask }: TasksViewProps) {
  const taskSearchInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<TabId>("suggestions");
  const [taskSort, setTaskSort] = useState<TaskSortOption>("newest");
  const [collapsedGroups, setCollapsedGroups] = useState<
    Set<NormalizedTaskStatus>
  >(new Set());
  const [suggestionSort, setSuggestionSort] =
    useState<SuggestionSortOption>("triage");
  const [taskTodayOnly, setTaskTodayOnly] = useState(false);
  const [suggestionTodayOnly, setSuggestionTodayOnly] = useState(false);
  const [taskAdvancedFilters, setTaskAdvancedFilters] =
    useState<TaskAdvancedFilters>(EMPTY_TASK_ADVANCED_FILTERS);
  const [suggestionAdvancedFilters, setSuggestionAdvancedFilters] =
    useState<SuggestionAdvancedFilters>(EMPTY_SUGGESTION_ADVANCED_FILTERS);
  const [taskSearch, setTaskSearch] = useState("");
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [modifyingId, setModifyingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [approvedId, setApprovedId] = useState<string | null>(null);
  const [rejectedId, setRejectedId] = useState<string | null>(null);
  const [transformingId, setTransformingId] = useState<string | null>(null);

  const {
    data: suggestions = [],
    isLoading: suggestionsLoading,
    isError: suggestionsError,
    error: suggestionsErrorDetail,
    refetch: refetchSuggestions,
  } = usePendingSuggestions();
  const { data: pendingCount = 0 } = usePendingSuggestionCount();
  const approveMutation = useApproveSuggestion();
  const modifyMutation = useModifySuggestion();
  const rejectMutation = useRejectSuggestion();
  const transformMutation = useTransformSuggestion();
  const { data: linearStatus, isLoading: linearStatusLoading } =
    useLinearStatus();
  const { data: jiraStatus, isLoading: jiraStatusLoading } = useJiraStatus();
  const isLinearConnected = linearStatus?.connected ?? false;
  const isJiraConnected = jiraStatus?.connected ?? false;

  const { data: linearTeamMembers = [] } = useLinearTeamMembers(isLinearConnected);
  const { data: jiraTeamMembers = [] } = useJiraTeamMembers(isJiraConnected);
  const teamMembers: LinearTeamMember[] = [
    ...linearTeamMembers,
    ...jiraTeamMembers.map((m): LinearTeamMember => ({
      id: m.accountId,
      name: m.displayName,
      email: m.emailAddress ?? "",
      displayName: m.displayName,
      avatarUrl: m.avatarUrls?.["48x48"],
      active: m.active,
      externalId: m.accountId,
    })),
  ];
  const isTaskProviderConnected = isLinearConnected || isJiraConnected;
  const isProviderStatusLoading = linearStatusLoading || jiraStatusLoading;

  const activeProviderType: TaskProviderType | undefined = isLinearConnected
    ? "LINEAR"
    : isJiraConnected
      ? "JIRA"
      : undefined;

  const {
    data: tasks = [],
    isLoading: tasksLoading,
    isError: tasksError,
    error: tasksErrorDetail,
    refetch: refetchTasks,
  } = useExternalTasks(
    activeProviderType ? { providerType: activeProviderType } : undefined,
    isTaskProviderConnected
  );

  const syncTasks = useSyncExternalTasks(activeProviderType);
  const { data: syncStatus } = useExternalTasksSyncStatus(
    isTaskProviderConnected
  );
  const isSyncing = syncTasks.isPending || (syncStatus?.inProgress ?? false);
  const deferredTaskSearch = useDeferredValue(taskSearch);

  const taskAssigneeOptions = useMemo(
    () => buildTaskAssigneeOptions(tasks),
    [tasks]
  );
  const suggestionAssigneeOptions = useMemo(
    () => buildSuggestionAssigneeOptions(suggestions),
    [suggestions]
  );

  const visibleTasks = useMemo(
    () =>
      applyTaskFiltersAndSort(tasks, {
        sort: taskSort,
        todayOnly: taskTodayOnly,
        searchQuery: deferredTaskSearch,
        filters: taskAdvancedFilters,
      }),
    [tasks, taskSort, taskTodayOnly, deferredTaskSearch, taskAdvancedFilters]
  );

  const groupedTasks = useMemo(() => {
    const map = new Map<NormalizedTaskStatus, ExternalTask[]>();
    for (const task of visibleTasks) {
      const group = map.get(task.status) ?? [];
      group.push(task);
      map.set(task.status, group);
    }
    return map;
  }, [visibleTasks]);

  const toggleGroup = (status: NormalizedTaskStatus) =>
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(status)) next.delete(status);
      else next.add(status);
      return next;
    });

  const visibleSuggestions = useMemo(
    () =>
      applySuggestionFiltersAndSort(suggestions, {
        sort: suggestionSort,
        todayOnly: suggestionTodayOnly,
        filters: suggestionAdvancedFilters,
      }),
    [
      suggestions,
      suggestionSort,
      suggestionTodayOnly,
      suggestionAdvancedFilters,
    ]
  );

  const taskAssigneeLabelMap = useMemo(
    () =>
      new Map(
        taskAssigneeOptions.map((option) => [option.value, option.label])
      ),
    [taskAssigneeOptions]
  );
  const suggestionAssigneeLabelMap = useMemo(
    () =>
      new Map(
        suggestionAssigneeOptions.map((option) => [option.value, option.label])
      ),
    [suggestionAssigneeOptions]
  );

  const taskActivePills = useMemo(
    () => [
      ...(taskTodayOnly
        ? [
            {
              key: "today",
              label: "Today",
              onRemove: () => setTaskTodayOnly(false),
            },
          ]
        : []),
      ...taskAdvancedFilters.priorities.map((priority) => ({
        key: `task-priority-${priority}`,
        label: `Priority: ${PRIORITY_LABELS[priority]}`,
        onRemove: () =>
          setTaskAdvancedFilters((previous) => ({
            ...previous,
            priorities: previous.priorities.filter(
              (value) => value !== priority
            ),
          })),
      })),
      ...taskAdvancedFilters.assignees.map((assignee) => ({
        key: `task-assignee-${assignee}`,
        label: `Assignee: ${taskAssigneeLabelMap.get(assignee) ?? assignee}`,
        onRemove: () =>
          setTaskAdvancedFilters((previous) => ({
            ...previous,
            assignees: previous.assignees.filter((value) => value !== assignee),
          })),
      })),
    ],
    [taskTodayOnly, taskAdvancedFilters, taskAssigneeLabelMap]
  );

  const suggestionActivePills = useMemo(
    () => [
      ...(suggestionTodayOnly
        ? [
            {
              key: "today",
              label: "Today",
              onRemove: () => setSuggestionTodayOnly(false),
            },
          ]
        : []),
      ...suggestionAdvancedFilters.priorities.map((priority) => ({
        key: `suggestion-priority-${priority}`,
        label: `Priority: ${PRIORITY_LABELS[priority]}`,
        onRemove: () =>
          setSuggestionAdvancedFilters((previous) => ({
            ...previous,
            priorities: previous.priorities.filter(
              (value) => value !== priority
            ),
          })),
      })),
      ...suggestionAdvancedFilters.assignees.map((assignee) => ({
        key: `suggestion-assignee-${assignee}`,
        label: `Assignee: ${suggestionAssigneeLabelMap.get(assignee) ?? assignee}`,
        onRemove: () =>
          setSuggestionAdvancedFilters((previous) => ({
            ...previous,
            assignees: previous.assignees.filter((value) => value !== assignee),
          })),
      })),
      ...suggestionAdvancedFilters.triageTiers.map((tier) => ({
        key: `suggestion-tier-${tier}`,
        label: `Tier: ${TIER_LABELS[tier]}`,
        onRemove: () =>
          setSuggestionAdvancedFilters((previous) => ({
            ...previous,
            triageTiers: previous.triageTiers.filter((value) => value !== tier),
          })),
      })),
    ],
    [suggestionTodayOnly, suggestionAdvancedFilters, suggestionAssigneeLabelMap]
  );

  const handleApprove = async (
    id: string,
    modifications?: SuggestionModifications
  ) => {
    setApprovingId(id);
    setApprovedId(null);
    const suggestion = suggestions.find((s) => s.id === id);
    try {
      const result = await approveMutation.mutateAsync({
        suggestionId: id,
        modifications,
      });
      if (!result.result.success) {
        throw new Error(result.result.error || "Failed to create task");
      }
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

  const handleModify = async (
    id: string,
    prompt: string
  ): Promise<TaskSuggestion> => {
    setModifyingId(id);
    try {
      const result = await modifyMutation.mutateAsync({
        suggestionId: id,
        prompt,
      });
      if (!result.success) {
        const message = result.error || "Failed to update suggestion";
        if (message.includes(LINEAR_RECONNECT_ERROR_CODE)) {
          toast.error(LINEAR_RECONNECT_MESSAGE);
          onSettingsClick?.("integrations");
          throw new Error(LINEAR_RECONNECT_MESSAGE);
        }
        if (message.includes(JIRA_RECONNECT_ERROR_CODE)) {
          toast.error(JIRA_RECONNECT_MESSAGE);
          onSettingsClick?.("integrations");
          throw new Error(JIRA_RECONNECT_MESSAGE);
        }
        throw new Error(message);
      }

      if (!result.suggestion) {
        throw new Error("Updated suggestion payload missing");
      }

      return result.suggestion;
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

  useEffect(() => {
    if (approvedId && !suggestions.some((s) => s.id === approvedId)) {
      setApprovedId(null);
    }
    if (rejectedId && !suggestions.some((s) => s.id === rejectedId)) {
      setRejectedId(null);
    }
  }, [suggestions, approvedId, rejectedId]);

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
      onError: (err) => {
        const message = err instanceof Error ? err.message : "Sync failed";
        if (message.includes(LINEAR_RECONNECT_ERROR_CODE)) {
          toast.error(LINEAR_RECONNECT_MESSAGE);
          onSettingsClick?.("integrations");
          return;
        }
        if (message.includes(JIRA_RECONNECT_ERROR_CODE)) {
          toast.error(JIRA_RECONNECT_MESSAGE);
          onSettingsClick?.("integrations");
          return;
        }
        toast.error(message);
      },
    });
  };

  const clearTaskFilters = () => {
    setTaskTodayOnly(false);
    setTaskAdvancedFilters({
      priorities: [],
      assignees: [],
    });
  };

  const clearSuggestionFilters = () => {
    setSuggestionTodayOnly(false);
    setSuggestionAdvancedFilters({
      priorities: [],
      assignees: [],
      triageTiers: [],
    });
  };

  const tabs = useMemo<TabItem<TabId>[]>(
    () => [
      {
        id: "suggestions",
        label: "Suggestions",
        icon: <HugeiconsIcon icon={SparklesIcon} size={16} weight="regular" />,
        badge: pendingCount > 0 ? pendingCount : undefined,
      },
      {
        id: "tasks",
        label: "Tasks",
        icon: <HugeiconsIcon icon={CheckListIcon} size={16} weight="regular" />,
      },
    ],
    [pendingCount]
  );

  const taskHasSearch = deferredTaskSearch.trim().length > 0;
  const taskHasExtraFilters =
    taskTodayOnly ||
    taskAdvancedFilters.priorities.length > 0 ||
    taskAdvancedFilters.assignees.length > 0;
  const taskCountSummary = `${visibleTasks.length} of ${tasks.length} tasks`;
  const suggestionCountSummary = `${visibleSuggestions.length} of ${suggestions.length} suggestions`;

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border">
        <div className="flex items-center justify-between px-2 py-2">
          <Tabs
            tabs={tabs}
            activeTab={activeTab}
            onChange={setActiveTab}
            ariaLabel="Tasks sections"
          />

          {activeTab === "tasks" && isTaskProviderConnected && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleSync}
              disabled={isSyncing}
              className="gap-1.5"
            >
              <HugeiconsIcon
                icon={RotateClockwiseIcon}
                size={14}
                className={cn(isSyncing && "animate-spin")}
              />
              {isSyncing ? "Syncing..." : "Sync"}
            </Button>
          )}
        </div>

        {activeTab === "tasks" && isTaskProviderConnected && (
          <>
            <TasksTabControls
              taskSort={taskSort}
              onTaskSortChange={setTaskSort}
              taskTodayOnly={taskTodayOnly}
              onTaskTodayToggle={() =>
                setTaskTodayOnly((previous) => !previous)
              }
              taskAdvancedFilters={taskAdvancedFilters}
              onTaskAdvancedFiltersChange={setTaskAdvancedFilters}
              taskAssigneeOptions={taskAssigneeOptions}
              taskSearch={taskSearch}
              onTaskSearchChange={setTaskSearch}
              isSearchExpanded={isSearchExpanded}
              onTaskSearchExpandedChange={setIsSearchExpanded}
              taskSearchInputRef={taskSearchInputRef}
            />
            <ActiveFilterPills
              pills={taskActivePills}
              onClearAll={clearTaskFilters}
            />
            <p
              className="px-2 pb-2 text-[11px] text-muted-foreground"
              aria-live="polite"
            >
              {taskCountSummary}
            </p>
          </>
        )}

        {activeTab === "suggestions" && (
          <>
            <SuggestionsTabControls
              suggestionSort={suggestionSort}
              onSuggestionSortChange={setSuggestionSort}
              suggestionTodayOnly={suggestionTodayOnly}
              onSuggestionTodayToggle={() =>
                setSuggestionTodayOnly((previous) => !previous)
              }
              suggestionAdvancedFilters={suggestionAdvancedFilters}
              onSuggestionAdvancedFiltersChange={setSuggestionAdvancedFilters}
              suggestionAssigneeOptions={suggestionAssigneeOptions}
            />
            <ActiveFilterPills
              pills={suggestionActivePills}
              onClearAll={clearSuggestionFilters}
            />
            <p
              className="px-2 pb-2 text-[11px] text-muted-foreground"
              aria-live="polite"
            >
              {suggestionCountSummary}
            </p>
          </>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-4">
        <div className="w-full space-y-2">
          {activeTab === "suggestions" ? (
            suggestionsLoading ? (
              <LoadingState message="Loading suggestions..." />
            ) : suggestionsError && suggestions.length === 0 ? (
              <SuggestionsErrorState
                message={
                  suggestionsErrorDetail instanceof Error
                    ? suggestionsErrorDetail.message
                    : "Failed to load suggestions"
                }
                onRetry={() => refetchSuggestions()}
              />
            ) : suggestions.length === 0 ? (
              <TasksEmptyState
                icon={SparklesIcon}
                title="No pending suggestions"
                description="AI suggestions from your meetings will appear here for review"
              />
            ) : visibleSuggestions.length === 0 ? (
              <TasksEmptyState
                icon={SparklesIcon}
                title="No matching suggestions"
                description="Try changing filters to see more suggestions"
              />
            ) : (
              <TriagedSuggestionsList
                suggestions={visibleSuggestions}
                teamMembers={teamMembers}
                sortMode={suggestionSort}
                onApprove={handleApprove}
                onModify={handleModify}
                onReject={handleReject}
                onTransformToUpdate={handleTransformToUpdate}
                approvingId={approvingId}
                modifyingId={modifyingId}
                rejectingId={rejectingId}
                approvedId={approvedId}
                rejectedId={rejectedId}
                transformingId={transformingId}
              />
            )
          ) : !isTaskProviderConnected ? (
            isProviderStatusLoading ? (
              <LoadingState message="Checking task provider connection..." />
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
              message={
                tasksErrorDetail instanceof Error
                  ? tasksErrorDetail.message
                  : "Failed to load tasks"
              }
              onRetry={() => refetchTasks()}
            />
          ) : visibleTasks.length === 0 ? (
            isSyncing ? (
              <TasksSyncingSkeleton />
            ) : (
              <TasksEmptyState
                icon={CheckListIcon}
                title={
                  taskHasSearch || taskHasExtraFilters
                    ? "No matching tasks"
                    : "No tasks found"
                }
                description={
                  taskHasSearch || taskHasExtraFilters
                    ? "Try changing filters or search keywords"
                    : `Tasks from ${isJiraConnected ? "Jira" : "Linear"} will appear here after syncing`
                }
              />
            )
          ) : (
            <GroupedTaskList
              groupedTasks={groupedTasks}
              collapsedGroups={collapsedGroups}
              onToggleGroup={toggleGroup}
              onSelectTask={onSelectTask}
              onSettingsClick={onSettingsClick}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function LoadingState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16">
      <SpinnerIcon size={24} className="animate-spin text-muted-foreground" />
      <p className="mt-3 text-sm text-muted-foreground">{message}</p>
    </div>
  );
}

function TasksEmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof SparklesIcon;
  title: string;
  description: string;
}) {
  return <EmptyState icon={Icon} title={title} description={description} />;
}

const TRIAGE_TIERS: { tier: TriageTier; label: string; color: string }[] = [
  { tier: "critical", label: "Critical", color: "text-red-400" },
  { tier: "should-do", label: "Should Do", color: "text-amber-400" },
  {
    tier: "nice-to-have",
    label: "Nice to Have",
    color: "text-muted-foreground",
  },
];

function TriagedSuggestionsList({
  suggestions,
  teamMembers,
  sortMode,
  onApprove,
  onModify,
  onReject,
  onTransformToUpdate,
  approvingId,
  modifyingId,
  rejectingId,
  approvedId,
  rejectedId,
  transformingId,
}: {
  suggestions: TaskSuggestion[];
  teamMembers: LinearTeamMember[];
  sortMode: SuggestionSortOption;
  onApprove: (id: string, modifications?: SuggestionModifications) => void;
  onModify: (id: string, prompt: string) => Promise<TaskSuggestion>;
  onReject: (id: string) => void;
  onTransformToUpdate: (id: string, key: string) => void;
  approvingId: string | null;
  modifyingId: string | null;
  rejectingId: string | null;
  approvedId: string | null;
  rejectedId: string | null;
  transformingId: string | null;
}) {
  if (sortMode !== "triage") {
    return (
      <>
        {suggestions.map((suggestion) => (
          <SuggestionCard
            key={suggestion.id}
            suggestion={suggestion}
            teamMembers={teamMembers}
            onApprove={onApprove}
            onModify={onModify}
            onReject={onReject}
            onTransformToUpdate={onTransformToUpdate}
            isApproving={approvingId === suggestion.id}
            isModifying={modifyingId === suggestion.id}
            isRejecting={rejectingId === suggestion.id}
            isApproved={approvedId === suggestion.id}
            isRejected={rejectedId === suggestion.id}
            isTransforming={transformingId === suggestion.id}
          />
        ))}
      </>
    );
  }

  const hasTriageData = suggestions.some((s) => s.triageTier);
  if (!hasTriageData) {
    return (
      <>
        {suggestions.map((suggestion) => (
          <SuggestionCard
            key={suggestion.id}
            suggestion={suggestion}
            teamMembers={teamMembers}
            onApprove={onApprove}
            onModify={onModify}
            onReject={onReject}
            onTransformToUpdate={onTransformToUpdate}
            isApproving={approvingId === suggestion.id}
            isModifying={modifyingId === suggestion.id}
            isRejecting={rejectingId === suggestion.id}
            isApproved={approvedId === suggestion.id}
            isRejected={rejectedId === suggestion.id}
            isTransforming={transformingId === suggestion.id}
          />
        ))}
      </>
    );
  }

  const grouped = new Map<TriageTier | "untriaged", TaskSuggestion[]>();
  for (const suggestion of suggestions) {
    const key = suggestion.triageTier ?? "untriaged";
    const group = grouped.get(key) ?? [];
    group.push(suggestion);
    grouped.set(key, group);
  }

  return (
    <>
      {TRIAGE_TIERS.map(({ tier, label, color }) => {
        const group = grouped.get(tier);
        if (!group?.length) return null;

        return (
          <div key={tier} className="space-y-2">
            <div className="flex items-center gap-2 pb-1 pt-2">
              <span
                className={cn(
                  "text-xs font-semibold uppercase tracking-wider",
                  color
                )}
              >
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
                teamMembers={teamMembers}
                onApprove={onApprove}
                onModify={onModify}
                onReject={onReject}
                onTransformToUpdate={onTransformToUpdate}
                isApproving={approvingId === suggestion.id}
                isModifying={modifyingId === suggestion.id}
                isRejecting={rejectingId === suggestion.id}
                isApproved={approvedId === suggestion.id}
                isRejected={rejectedId === suggestion.id}
                isTransforming={transformingId === suggestion.id}
              />
            ))}
          </div>
        );
      })}

      {grouped.get("untriaged")?.map((suggestion) => (
        <SuggestionCard
          key={suggestion.id}
          suggestion={suggestion}
          teamMembers={teamMembers}
          onApprove={onApprove}
          onModify={onModify}
          onReject={onReject}
          onTransformToUpdate={onTransformToUpdate}
          isApproving={approvingId === suggestion.id}
          isModifying={modifyingId === suggestion.id}
          isRejecting={rejectingId === suggestion.id}
          isApproved={approvedId === suggestion.id}
          isRejected={rejectedId === suggestion.id}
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
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
        <HugeiconsIcon
          icon={NineCircleIcon}
          size={24}
          className="text-destructive"
        />
      </div>
      <h3 className="text-sm font-medium text-foreground">
        Failed to load tasks
      </h3>
      <p className="mt-1 max-w-sm text-center text-xs text-muted-foreground">
        {message}
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={onRetry}
        className="mt-4 gap-1.5"
      >
        <HugeiconsIcon icon={RotateClockwiseIcon} size={14} />
        Retry
      </Button>
    </div>
  );
}

function SuggestionsErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
        <HugeiconsIcon
          icon={SparklesIcon}
          size={22}
          className="text-destructive"
        />
      </div>
      <h3 className="text-sm font-medium text-foreground">
        Failed to load suggestions
      </h3>
      <p className="mt-1 max-w-sm text-center text-xs text-muted-foreground">
        {message}
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={onRetry}
        className="mt-4 gap-1.5"
      >
        <HugeiconsIcon icon={RotateClockwiseIcon} size={14} />
        Retry
      </Button>
    </div>
  );
}

function NotConnectedState({
  onSettingsClick,
}: {
  onSettingsClick?: (
    tab?:
      | "profile"
      | "integrations"
      | "mcp"
      | "team"
      | "refer"
      | "billing"
      | "organization"
      | "about"
  ) => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        <HugeiconsIcon
          icon={CheckListIcon}
          size={24}
          className="text-muted-foreground"
        />
      </div>
      <h3 className="text-sm font-medium text-foreground">Connect a Task Provider</h3>
      <p className="mt-1 max-w-sm text-center text-xs text-muted-foreground">
        Connect Linear or Jira in Settings to sync and view your tasks
      </p>
      <Button
        variant="default"
        size="sm"
        className="mt-4 gap-1.5"
        onClick={() => onSettingsClick?.("integrations")}
      >
        <HugeiconsIcon icon={CheckmarkCircle01Icon} size={14} weight="fill" />
        Go to Settings
      </Button>
    </div>
  );
}
