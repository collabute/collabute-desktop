import { HugeiconsIcon, SpinnerIcon } from "@renderer/lib/hugeicons";
import {
  CheckmarkCircle01Icon,
  NineCircleIcon,
  RotateClockwiseIcon,
} from "@hugeicons/core-free-icons";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@renderer/lib/utils";
import { Button } from "@renderer/components/ui/button";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { PAGE_CONTENT_CLASS } from "@renderer/components/layout/page-container";
import { Tabs, type TabItem } from "@renderer/components/ui/tabs";
import { TasksAiBar } from "./tasks-ai-bar";
import { TasksActionItemsPanel } from "./tasks-action-items-panel";
import {
  useExternalTasksInfinite,
  useSyncExternalTasks,
  useExternalTasksSyncStatus,
} from "@renderer/features/tasks/hooks/use-external-task-queries";
import { useActiveTaskProvider } from "@renderer/features/tasks/hooks/use-active-task-provider";
import { formatLastSyncedLabel } from "@renderer/features/tasks/lib/external-task-sync-utils";
import { TasksSyncingSkeleton } from "./task-card-skeleton";
import type {
  ExternalTask,
  NormalizedTaskPriority,
  NormalizedTaskStatus,
  RecordingState,
  TaskSuggestion,
} from "@shared/types";
import type { RedirectToHomeChatHandler } from "@renderer/features/chat/lib/redirect-home-chat";
import { getSubscriptionGateFromError } from "@renderer/lib/subscription-gate";
import { openPaywall } from "@renderer/features/paywall";
import {
  UnifiedTaskControls,
  ActiveFilterPills,
  EMPTY_UNIFIED_FILTERS,
  type UnifiedFilters,
  type ActiveFilterPill,
} from "./unified-task-controls";
import { UnifiedTaskList } from "./unified-task-list";
import {
  applyTaskFiltersAndSort,
  buildTaskAssigneeOptions,
  type TaskSortOption,
} from "./tasks-listing";
import { usePendingSuggestionCount } from "@renderer/features/tasks/hooks/use-suggestion-queries";
import { getTaskProviderDisplay } from "@renderer/features/tasks/lib/task-provider-display";
import { enrichTasksAssigneeAvatars } from "@renderer/features/tasks/lib/resolve-task-assignee-avatar";
import { useTeamMembers } from "@renderer/features/settings/hooks/use-team-queries";

type TasksPageTab = "action-items" | "tasks";

const LINEAR_RECONNECT_ERROR_CODE = "[LINEAR_RECONNECT_REQUIRED]";
const LINEAR_RECONNECT_MESSAGE =
  "Linear access expired. Reconnect Linear in Integrations.";
const JIRA_RECONNECT_ERROR_CODE = "[JIRA_RECONNECT_REQUIRED]";
const JIRA_RECONNECT_MESSAGE =
  "Jira access expired. Reconnect Jira in Integrations.";

const PRIORITY_LABELS: Record<NormalizedTaskPriority, string> = {
  URGENT: "Urgent",
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
  NONE: "None",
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
  onOpenMeetingSource?: (suggestion: TaskSuggestion) => void;
  projectFilterId?: string | null;
  onClearProjectFilter?: () => void;
  onRedirectToHomeChat: RedirectToHomeChatHandler;
  recording?: RecordingState | null;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
};

export function TasksView({
  onSettingsClick,
  onSelectTask,
  onOpenMeetingSource,
  projectFilterId,
  onClearProjectFilter,
  onRedirectToHomeChat,
  recording,
  onStartRecording,
  onStopRecording,
}: TasksViewProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<TasksPageTab>("action-items");

  // ── Unified filter state ─────────────────────────────────────
  const [sort, setSort] = useState<TaskSortOption>("newest");
  const [todayOnly, setTodayOnly] = useState(false);
  const [filters, setFilters] = useState<UnifiedFilters>(EMPTY_UNIFIED_FILTERS);
  const [search, setSearch] = useState("");
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [manualSyncError, setManualSyncError] = useState<string | null>(null);
  const deferredSearch = useDeferredValue(search);

  // ── Task group collapse state ────────────────────────────────
  const [collapsedGroups, setCollapsedGroups] = useState<
    Set<NormalizedTaskStatus>
  >(new Set());

  // ── Data queries ─────────────────────────────────────────────
  const {
    providerType: activeProviderType,
    isConnected: isTaskProviderConnected,
    isNativeTasks,
    needsExternalIntegration,
    taskDestination,
    isLoading: isProviderStatusLoading,
  } = useActiveTaskProvider();

  const {
    data: taskPages,
    isLoading: tasksLoading,
    isError: tasksError,
    error: tasksErrorDetail,
    refetch: refetchTasks,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useExternalTasksInfinite(
    { providerType: activeProviderType },
    isTaskProviderConnected && !isProviderStatusLoading
  );
  const { data: orgMembers = [] } = useTeamMembers({ enabled: isNativeTasks });

  const tasks = useMemo(() => {
    const rawTasks = taskPages?.pages.flatMap((page) => page.tasks) ?? [];
    if (!isNativeTasks) return rawTasks;
    return enrichTasksAssigneeAvatars(rawTasks, orgMembers);
  }, [taskPages, isNativeTasks, orgMembers]);

  // Tasks live behind the gateway's premium gate: when a connected provider's
  // reads start 403ing (trial ended, downgrade, past due), show the pricing
  // paywall instead of a raw error state.
  const tasksGate = getSubscriptionGateFromError(tasksErrorDetail);
  const hasAutoOpenedPaywall = useRef(false);
  useEffect(() => {
    if (tasksGate && tasks.length === 0 && !hasAutoOpenedPaywall.current) {
      hasAutoOpenedPaywall.current = true;
      openPaywall({ ...tasksGate, source: "tasks-view" });
    }
  }, [tasksGate, tasks.length]);
  const taskTotal =
    taskPages?.pages.at(-1)?.total ??
    taskPages?.pages[0]?.total ??
    tasks.length;
  const hasMoreTasksToLoad = hasNextPage && tasks.length < taskTotal;

  const syncTasks = useSyncExternalTasks(
    isNativeTasks ? undefined : activeProviderType
  );
  const { data: syncStatus } = useExternalTasksSyncStatus(
    isTaskProviderConnected && !isNativeTasks,
    isNativeTasks ? undefined : activeProviderType
  );
  const isSyncing =
    !isNativeTasks &&
    (syncTasks.isPending || (syncStatus?.inProgress ?? false));
  const lastSyncedLabel = formatLastSyncedLabel(
    syncStatus?.lastSyncedAt ?? null
  );
  const syncErrorMessage = syncStatus?.lastSyncError ?? null;
  const { data: pendingSuggestionCount = 0 } = usePendingSuggestionCount();
  const taskProviderLabel =
    getTaskProviderDisplay(activeProviderType).name;

  const taskTabs = useMemo<TabItem<TasksPageTab>[]>(
    () => [
      {
        id: "action-items",
        label: "Action items",
        badge:
          pendingSuggestionCount > 0
            ? pendingSuggestionCount > 99
              ? "99+"
              : pendingSuggestionCount
            : undefined,
      },
      { id: "tasks", label: "Tasks" },
    ],
    [pendingSuggestionCount]
  );

  // ── Assignee options (merged from both sources) ──────────────
  const taskAssigneeOptions = useMemo(
    () => buildTaskAssigneeOptions(tasks),
    [tasks]
  );

  const projectScopedTasks = useMemo(() => {
    if (!projectFilterId) return tasks;
    return tasks.filter((task) => task.projectId === projectFilterId);
  }, [tasks, projectFilterId]);

  const projectFilterLabel = useMemo(() => {
    if (!projectFilterId) return null;
    const match = tasks.find((task) => task.projectId === projectFilterId);
    return match?.projectName ?? "Project";
  }, [tasks, projectFilterId]);

  // ── Filtered + sorted results ────────────────────────────────
  const visibleTasks = useMemo(
    () =>
      applyTaskFiltersAndSort(projectScopedTasks, {
        sort,
        todayOnly,
        searchQuery: deferredSearch,
        filters: {
          priorities: filters.priorities,
          assignees: filters.assignees,
        },
      }),
    [
      projectScopedTasks,
      sort,
      todayOnly,
      deferredSearch,
      filters.priorities,
      filters.assignees,
    ]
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

  // ── Assignee label maps (for filter pills) ──────────────────
  const assigneeLabelMap = useMemo(
    () =>
      new Map(
        taskAssigneeOptions.map((option) => [option.value, option.label])
      ),
    [taskAssigneeOptions]
  );

  // ── Active filter pills ──────────────────────────────────────
  const activePills = useMemo<ActiveFilterPill[]>(
    () => [
      ...(projectFilterId && projectFilterLabel
        ? [
            {
              key: `project-${projectFilterId}`,
              label: `Project: ${projectFilterLabel}`,
              onRemove: () => onClearProjectFilter?.(),
            },
          ]
        : []),
      ...(todayOnly
        ? [
            {
              key: "today",
              label: "Today",
              onRemove: () => setTodayOnly(false),
            },
          ]
        : []),
      ...filters.priorities.map((priority) => ({
        key: `priority-${priority}`,
        label: `Priority: ${PRIORITY_LABELS[priority]}`,
        onRemove: () =>
          setFilters((prev) => ({
            ...prev,
            priorities: prev.priorities.filter((v) => v !== priority),
          })),
      })),
      ...filters.assignees.map((assignee) => ({
        key: `assignee-${assignee}`,
        label: `Assignee: ${assigneeLabelMap.get(assignee) ?? assignee}`,
        onRemove: () =>
          setFilters((prev) => ({
            ...prev,
            assignees: prev.assignees.filter((v) => v !== assignee),
          })),
      })),
    ],
    [
      todayOnly,
      filters,
      assigneeLabelMap,
      projectFilterId,
      projectFilterLabel,
      onClearProjectFilter,
    ]
  );

  const clearAllFilters = () => {
    onClearProjectFilter?.();
    setTodayOnly(false);
    setFilters(EMPTY_UNIFIED_FILTERS);
  };

  const handleSync = () => {
    setManualSyncError(null);
    syncTasks.mutate(
      { providerType: activeProviderType, fullSync: false },
      {
        onSuccess: () => setManualSyncError(null),
        onError: (err) => {
          const message = err instanceof Error ? err.message : "Sync failed";
          if (message.includes(LINEAR_RECONNECT_ERROR_CODE)) {
            setManualSyncError(LINEAR_RECONNECT_MESSAGE);
            return;
          }
          if (message.includes(JIRA_RECONNECT_ERROR_CODE)) {
            setManualSyncError(JIRA_RECONNECT_MESSAGE);
            return;
          }
          setManualSyncError(message);
        },
      }
    );
  };

  // ── Computed flags ───────────────────────────────────────────
  const countSummary = `Showing ${visibleTasks.length} of ${taskTotal} tasks`;

  // ── Determine what to show ───────────────────────────────────
  const showLoadingState = tasksLoading && tasks.length === 0;
  const showProviderLoading = isProviderStatusLoading && !isTaskProviderConnected;

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-background">
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className={cn(PAGE_CONTENT_CLASS, "pb-20")}>
          <div className="mb-4 flex justify-center">
            <Tabs
              tabs={taskTabs}
              activeTab={activeTab}
              onChange={setActiveTab}
              ariaLabel="Tasks sections"
              variant="segmented"
            />
          </div>

          {activeTab === "action-items" ? (
            <TasksActionItemsPanel
              onOpenMeetingSource={onOpenMeetingSource}
              onSettingsClick={() => onSettingsClick?.("integrations")}
            />
          ) : (
            <div className="space-y-3">
              {needsExternalIntegration ? (
                <InlineNotice tone="warning">
                  Your organization prefers{" "}
                  {getTaskProviderDisplay(taskDestination).name} for tasks. Connect
                  it in Settings to send approved action items there instead of
                  Collabute.
                </InlineNotice>
              ) : null}
              {!isNativeTasks ? (
                <div className="flex items-center justify-end gap-2">
                  {(lastSyncedLabel || syncErrorMessage) && (
                    <span
                      className={cn(
                        "hidden text-xs sm:inline",
                        syncErrorMessage
                          ? "text-destructive"
                          : "text-muted-foreground"
                      )}
                    >
                      {syncErrorMessage ?? lastSyncedLabel}
                    </span>
                  )}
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
                </div>
              ) : null}

              <UnifiedTaskControls
                sort={sort}
                onSortChange={setSort}
                todayOnly={todayOnly}
                onTodayToggle={() => setTodayOnly((p) => !p)}
                filters={filters}
                onFiltersChange={setFilters}
                assigneeOptions={taskAssigneeOptions}
                search={search}
                onSearchChange={setSearch}
                isSearchExpanded={isSearchExpanded}
                onSearchExpandedChange={setIsSearchExpanded}
                searchInputRef={searchInputRef}
              />
              <ActiveFilterPills
                pills={activePills}
                onClearAll={clearAllFilters}
              />
              <p
                className="text-xs text-muted-foreground"
                aria-live="polite"
              >
                {countSummary}
              </p>
            </div>
          )}

          {activeTab === "tasks" && manualSyncError ? (
            <InlineNotice tone="error">
              <span>{manualSyncError}</span>
              {(manualSyncError === LINEAR_RECONNECT_MESSAGE ||
                manualSyncError === JIRA_RECONNECT_MESSAGE) && (
                <button
                  type="button"
                  className="ml-2 font-medium underline underline-offset-2 hover:no-underline"
                  onClick={() => onSettingsClick?.("integrations")}
                >
                  Open integrations
                </button>
              )}
            </InlineNotice>
          ) : null}

          {activeTab === "tasks" ? (
          <div className="w-full space-y-2">
          {showLoadingState ? (
            <LoadingState message="Loading tasks..." />
          ) : showProviderLoading ? (
            <LoadingState message="Checking task provider connection..." />
          ) : tasksGate && tasks.length === 0 ? (
            <TasksGatedState
              onViewPlans={() =>
                openPaywall({ ...tasksGate, source: "tasks-view" })
              }
            />
          ) : tasksError && tasks.length === 0 ? (
            <TasksErrorState
              message={
                tasksErrorDetail instanceof Error
                  ? tasksErrorDetail.message
                  : "Failed to load tasks"
              }
              onRetry={() => refetchTasks()}
            />
          ) : tasks.length === 0 ? (
            isNativeTasks ? (
              <TasksEmptyState
                icon={CheckmarkCircle01Icon}
                title="No tasks yet"
                description="Approved action items will appear here."
              />
            ) : isSyncing || (!syncStatus?.lastSyncedAt && !syncErrorMessage) ? (
              <TasksSyncingSkeleton />
            ) : (
              <TasksEmptyState
                icon={CheckmarkCircle01Icon}
                title="No tasks found"
                description={
                  syncErrorMessage ??
                  `Tasks from ${taskProviderLabel} will appear here after syncing`
                }
              />
            )
          ) : visibleTasks.length === 0 ? (
            <TasksEmptyState
              icon={CheckmarkCircle01Icon}
              title="No matching tasks"
              description="Try changing filters or search keywords"
            />
          ) : (
            <>
              <UnifiedTaskList
                groupedTasks={groupedTasks}
                collapsedGroups={collapsedGroups}
                onToggleGroup={toggleGroup}
                onSelectTask={onSelectTask}
                onSettingsClick={onSettingsClick}
              />
              {hasMoreTasksToLoad ? (
                <div className="flex justify-center pt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => fetchNextPage()}
                    disabled={isFetchingNextPage}
                  >
                    {isFetchingNextPage ? "Loading..." : "Load more tasks"}
                  </Button>
                </div>
              ) : null}
            </>
          )}
          </div>
          ) : null}
        </div>
      </div>

      {/* ── Bottom: AI Chat Bar ────────────────────────── */}
      <TasksAiBar
        onRedirectToHomeChat={onRedirectToHomeChat}
        recording={recording}
        onStartRecording={onStartRecording}
        onStopRecording={onStopRecording}
      />
    </div>
  );
}

/* ─── State Components ──────────────────────────────────── */

function LoadingState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16">
      <SpinnerIcon size={24} className="animate-spin text-muted-foreground" />
      <p className="mt-3 text-base text-muted-foreground">{message}</p>
    </div>
  );
}

function TasksEmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof CheckmarkCircle01Icon;
  title: string;
  description: string;
}) {
  return <EmptyState icon={Icon} title={title} description={description} />;
}

function TasksGatedState({ onViewPlans }: { onViewPlans: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-16">
      <h3 className="text-base font-medium text-foreground">
        Tasks need a paid plan
      </h3>
      <p className="mt-1 max-w-sm text-center text-sm text-muted-foreground">
        Your workspace plan no longer includes task sync. Upgrade to keep
        working with Linear and Jira tasks.
      </p>
      <Button size="sm" onClick={onViewPlans} className="mt-4">
        View plans
      </Button>
    </div>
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
      <h3 className="text-base font-medium text-foreground">
        Failed to load tasks
      </h3>
      <p className="mt-1 max-w-sm text-center text-sm text-muted-foreground">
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
          icon={CheckmarkCircle01Icon}
          size={24}
          className="text-muted-foreground"
        />
      </div>
      <h3 className="text-base font-medium text-foreground">
        Connect a Task Provider
      </h3>
      <p className="mt-1 max-w-sm text-center text-sm text-muted-foreground">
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
