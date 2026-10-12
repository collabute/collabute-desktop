import { LoadingState as ContentLoadingState } from "@renderer/components/ui/loading-state";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { RotateClockwiseIcon } from "@hugeicons/core-free-icons";
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { PAGE_CONTENT_CLASS } from "@renderer/components/layout/page-container";
import { Tabs, type TabItem } from "@renderer/components/ui/tabs";
import { FloatingAskBar } from "@renderer/features/chat/components/floating-ask-bar";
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
const LINEAR_RECONNECT_MESSAGE = t(
  "Linear access expired. Reconnect Linear in Integrations."
);
const JIRA_RECONNECT_ERROR_CODE = "[JIRA_RECONNECT_REQUIRED]";
const JIRA_RECONNECT_MESSAGE = t(
  "Jira access expired. Reconnect Jira in Integrations."
);

const PRIORITY_LABELS: Record<NormalizedTaskPriority, string> = {
  URGENT: t("Urgent"),
  HIGH: t("High"),
  MEDIUM: t("Medium"),
  LOW: t("Low"),
  NONE: t("None"),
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
  const taskProviderLabel = getTaskProviderDisplay(activeProviderType).name;

  const taskTabs = useMemo<TabItem<TasksPageTab>[]>(
    () => [
      {
        id: "action-items",
        label: t("Action items"),
        badge:
          pendingSuggestionCount > 0
            ? pendingSuggestionCount > 99
              ? t("{count}+", { count: 99 })
              : pendingSuggestionCount
            : undefined,
      },
      { id: "tasks", label: t("Tasks") },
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
    return match?.projectName ?? t("Project");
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
              label: t("Project: {name}", { name: projectFilterLabel }),
              onRemove: () => onClearProjectFilter?.(),
            },
          ]
        : []),
      ...(todayOnly
        ? [
            {
              key: "today",
              label: t("Today"),
              onRemove: () => setTodayOnly(false),
            },
          ]
        : []),
      ...filters.priorities.map((priority) => ({
        key: `priority-${priority}`,
        label: t("Priority: {priority}", {
          priority: PRIORITY_LABELS[priority],
        }),
        onRemove: () =>
          setFilters((prev) => ({
            ...prev,
            priorities: prev.priorities.filter((v) => v !== priority),
          })),
      })),
      ...filters.assignees.map((assignee) => ({
        key: `assignee-${assignee}`,
        label: t("Assignee: {name}", {
          name: assigneeLabelMap.get(assignee) ?? assignee,
        }),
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
          const message = err instanceof Error ? err.message : t("Sync failed");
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
  const countSummary =
    visibleTasks.length === taskTotal
      ? taskTotal === 1
        ? t("1 task")
        : t("{count} tasks", { count: taskTotal })
      : t("{shown} of {total}", {
          shown: visibleTasks.length,
          total: taskTotal,
        });
  const headline = [
    pendingSuggestionCount > 0
      ? pendingSuggestionCount === 1
        ? t("1 action item to review")
        : t("{count} action items to review", {
            count: pendingSuggestionCount,
          })
      : null,
    taskTotal > 0
      ? taskTotal === 1
        ? t("1 task")
        : t("{count} tasks", { count: taskTotal })
      : null,
    isNativeTasks
      ? null
      : t("Synced with {provider}", { provider: taskProviderLabel }),
  ]
    .filter(Boolean)
    .join(" · ");

  // ── Determine what to show ───────────────────────────────────
  const showLoadingState = tasksLoading && tasks.length === 0;
  const showProviderLoading =
    isProviderStatusLoading && !isTaskProviderConnected;

  return (
    <div className="ui-page-enter relative flex h-full min-h-0 min-w-0 flex-col bg-background">
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div
          className={cn(
            PAGE_CONTENT_CLASS,
            "max-w-[1000px] space-y-0 pb-28 pt-10 sm:pt-12"
          )}
        >
          <header>
            <h1 className="headline-arrive font-display text-[38px] leading-[1.02] tracking-[-0.03em] text-foreground">
              {t("Tasks.")}
              <em className="block font-light italic">
                {t("Nothing falls through.")}
              </em>
            </h1>
            {headline ? (
              <p className="headline-arrive-sub mt-3 text-[13.5px] text-muted-foreground">
                {headline}
              </p>
            ) : null}
          </header>

          <div
            className="home-rise mb-6 mt-7"
            style={{ "--home-rise-delay": "220ms" } as CSSProperties}
          >
            <Tabs
              tabs={taskTabs}
              activeTab={activeTab}
              onChange={setActiveTab}
              ariaLabel={t("Tasks sections")}
              variant="pill"
              showTrack={false}
            />
          </div>

          {activeTab === "action-items" ? (
            <TasksActionItemsPanel
              onOpenMeetingSource={onOpenMeetingSource}
              onSettingsClick={() => onSettingsClick?.("integrations")}
            />
          ) : (
            <div className="mb-6 space-y-3">
              {needsExternalIntegration ? (
                <InlineNotice tone="warning">
                  {t(
                    "Your organization prefers {provider} for tasks. Connect it in Settings to send approved action items there instead of Collabute.",
                    { provider: getTaskProviderDisplay(taskDestination).name }
                  )}
                </InlineNotice>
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
                searchInputRef={searchInputRef}
              />
              <ActiveFilterPills
                pills={activePills}
                onClearAll={clearAllFilters}
              />
              <div className="flex items-center justify-between gap-3 px-1 pt-1">
                <p
                  className="font-mono text-caption text-muted-foreground"
                  aria-live="polite"
                >
                  {countSummary}
                </p>
                {!isNativeTasks ? (
                  <div className="flex items-center gap-2.5">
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
                    <button
                      type="button"
                      onClick={handleSync}
                      disabled={isSyncing}
                      className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border px-3 text-[11.5px] font-medium text-foreground transition-colors hover:border-foreground/25 disabled:opacity-60"
                    >
                      <HugeiconsIcon
                        icon={RotateClockwiseIcon}
                        size={12}
                        className={cn(isSyncing && "animate-spin")}
                      />
                      {isSyncing ? t("Syncing…") : t("Sync")}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          )}

          {activeTab === "tasks" && manualSyncError ? (
            <InlineNotice tone="error">
              <span>{manualSyncError}</span>
              {(manualSyncError === LINEAR_RECONNECT_MESSAGE ||
                manualSyncError === JIRA_RECONNECT_MESSAGE) && (
                <button
                  type="button"
                  className="ms-2 font-medium underline underline-offset-2 hover:no-underline"
                  onClick={() => onSettingsClick?.("integrations")}
                >
                  {t("Open connectors")}
                </button>
              )}
            </InlineNotice>
          ) : null}

          {activeTab === "tasks" ? (
            <div className="w-full">
              {showLoadingState ? (
                <LoadingState message={t("Loading your tasks…")} />
              ) : showProviderLoading ? (
                <LoadingState message={t("Checking your task connection…")} />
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
                      : t("Failed to load tasks")
                  }
                  onRetry={() => refetchTasks()}
                />
              ) : tasks.length === 0 ? (
                isNativeTasks ? (
                  <TasksMessage
                    title={t("No tasks yet.")}
                    body={t("Approve an action item and it lands here.")}
                  />
                ) : isSyncing ||
                  (!syncStatus?.lastSyncedAt && !syncErrorMessage) ? (
                  <TasksSyncingSkeleton />
                ) : (
                  <TasksMessage
                    title={t("Nothing synced yet.")}
                    body={
                      syncErrorMessage ??
                      t(
                        "Tasks from {provider} show up here after the next sync.",
                        {
                          provider: taskProviderLabel,
                        }
                      )
                    }
                  />
                )
              ) : visibleTasks.length === 0 ? (
                <TasksMessage
                  title={t("No tasks fit these filters.")}
                  body={t("Clear a filter or try another word.")}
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
                    <div className="flex justify-center pt-5">
                      <button
                        type="button"
                        onClick={() => fetchNextPage()}
                        disabled={isFetchingNextPage}
                        className="inline-flex h-8 items-center rounded-full border border-border px-4 text-[12.5px] font-medium text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground disabled:opacity-60"
                      >
                        {isFetchingNextPage ? t("Loading…") : t("Load more")}
                      </button>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {/* ── Bottom: AI Chat Bar ────────────────────────── */}
      <FloatingAskBar
        placeholder={t("Ask AI about your tasks…")}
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
  return <ContentLoadingState label={message} />;
}

function TasksMessage({
  title,
  body,
  action,
}: {
  title: ReactNode;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-20 text-center">
      <p className="font-display text-[26px] leading-tight tracking-[-0.02em] text-foreground">
        {title}
      </p>
      <p className="mt-2 max-w-sm text-small leading-5 text-muted-foreground">
        {body}
      </p>
      {action}
    </div>
  );
}

function TasksGatedState({ onViewPlans }: { onViewPlans: () => void }) {
  return (
    <TasksMessage
      title={t("Tasks are part of Pro.")}
      body={t(
        "Your workspace plan no longer includes task sync. Upgrade to keep working with Linear and Jira tasks."
      )}
      action={
        <button
          type="button"
          onClick={onViewPlans}
          className="mt-5 inline-flex h-9 items-center rounded-full bg-primary px-4 text-[12.5px] font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          {t("See plans")}
        </button>
      }
    />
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
    <TasksMessage
      title={t("Couldn't load your tasks.")}
      body={message}
      action={
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-4 text-[12.5px] font-medium text-foreground transition-colors hover:border-foreground/25"
        >
          <HugeiconsIcon icon={RotateClockwiseIcon} size={13} />
          {t("Try again")}
        </button>
      }
    />
  );
}
