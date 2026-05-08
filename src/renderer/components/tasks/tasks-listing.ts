import type {
  ExternalTask,
  NormalizedTaskPriority,
  TaskSuggestion,
  TriageTier,
} from "../../../shared/types";

export type TaskSortOption = "newest" | "oldest";
export type SuggestionSortOption = "triage" | "newest" | "oldest";
export type SuggestionTierFilter = TriageTier | "untriaged";

export interface TaskAdvancedFilters {
  priorities: NormalizedTaskPriority[];
  assignees: string[];
}

export interface SuggestionAdvancedFilters {
  priorities: NormalizedTaskPriority[];
  assignees: string[];
  triageTiers: SuggestionTierFilter[];
}

export interface FilterOption {
  value: string;
  label: string;
  count: number;
}

export const UNASSIGNED_FILTER_VALUE = "__unassigned__";

interface TaskFilterAndSortParams {
  sort: TaskSortOption;
  todayOnly: boolean;
  searchQuery?: string;
  filters: TaskAdvancedFilters;
  now?: Date;
}

interface SuggestionFilterAndSortParams {
  sort: SuggestionSortOption;
  todayOnly: boolean;
  filters: SuggestionAdvancedFilters;
  now?: Date;
}

function toTimestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

function compareByCreatedAtThenTitle(
  leftCreatedAt: string | null | undefined,
  rightCreatedAt: string | null | undefined,
  leftTitle: string,
  rightTitle: string,
  sort: Exclude<SuggestionSortOption, "triage">
) {
  const leftTime = toTimestamp(leftCreatedAt);
  const rightTime = toTimestamp(rightCreatedAt);

  if (leftTime === null && rightTime !== null) return 1;
  if (leftTime !== null && rightTime === null) return -1;

  if (leftTime !== null && rightTime !== null && leftTime !== rightTime) {
    return sort === "newest" ? rightTime - leftTime : leftTime - rightTime;
  }

  return leftTitle.localeCompare(rightTitle, undefined, {
    sensitivity: "base",
  });
}

function normalizeText(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function buildTaskAssigneeValue(task: ExternalTask): string {
  if (task.assigneeExternalId) return `external:${task.assigneeExternalId}`;
  const normalizedName = normalizeText(task.assigneeName);
  return normalizedName ? `name:${normalizedName}` : UNASSIGNED_FILTER_VALUE;
}

function buildSuggestionAssigneeValue(suggestion: TaskSuggestion): string {
  if (suggestion.suggestedAssigneeLinearId) {
    return `external:${suggestion.suggestedAssigneeLinearId}`;
  }
  const normalizedName = normalizeText(suggestion.suggestedAssigneeName);
  return normalizedName ? `name:${normalizedName}` : UNASSIGNED_FILTER_VALUE;
}

function buildTaskSearchContent(task: ExternalTask) {
  return [
    task.externalKey,
    task.title,
    task.description ?? "",
    task.assigneeName ?? "",
    task.status,
    task.priority,
  ]
    .join(" ")
    .toLowerCase();
}

export function isCreatedTodayLocal(iso: string, now: Date): boolean {
  const timestamp = toTimestamp(iso);
  if (timestamp === null) return false;

  const created = new Date(timestamp);
  return (
    created.getFullYear() === now.getFullYear() &&
    created.getMonth() === now.getMonth() &&
    created.getDate() === now.getDate()
  );
}

export function applyTaskFiltersAndSort(
  tasks: ExternalTask[],
  params: TaskFilterAndSortParams
): ExternalTask[] {
  const now = params.now ?? new Date();
  const query = params.searchQuery?.trim().toLowerCase() ?? "";
  const hasPriorityFilter = params.filters.priorities.length > 0;
  const hasAssigneeFilter = params.filters.assignees.length > 0;
  const assigneeFilterSet = new Set(params.filters.assignees);

  return tasks
    .filter((task) => {
      if (params.todayOnly && !isCreatedTodayLocal(task.createdAt, now)) {
        return false;
      }

      if (
        hasPriorityFilter &&
        !params.filters.priorities.includes(task.priority)
      ) {
        return false;
      }

      if (
        hasAssigneeFilter &&
        !assigneeFilterSet.has(buildTaskAssigneeValue(task))
      ) {
        return false;
      }

      if (query && !buildTaskSearchContent(task).includes(query)) {
        return false;
      }

      return true;
    })
    .sort((left, right) =>
      compareByCreatedAtThenTitle(
        left.createdAt,
        right.createdAt,
        left.title,
        right.title,
        params.sort
      )
    );
}

export function applySuggestionFiltersAndSort(
  suggestions: TaskSuggestion[],
  params: SuggestionFilterAndSortParams
): TaskSuggestion[] {
  const now = params.now ?? new Date();
  const hasPriorityFilter = params.filters.priorities.length > 0;
  const hasAssigneeFilter = params.filters.assignees.length > 0;
  const hasTriageTierFilter = params.filters.triageTiers.length > 0;
  const assigneeFilterSet = new Set(params.filters.assignees);
  const triageTierFilterSet = new Set(params.filters.triageTiers);

  const filtered = suggestions.filter((suggestion) => {
    if (params.todayOnly && !isCreatedTodayLocal(suggestion.createdAt, now)) {
      return false;
    }

    const priority = suggestion.suggestedPriority ?? "NONE";
    if (hasPriorityFilter && !params.filters.priorities.includes(priority)) {
      return false;
    }

    if (
      hasAssigneeFilter &&
      !assigneeFilterSet.has(buildSuggestionAssigneeValue(suggestion))
    ) {
      return false;
    }

    if (hasTriageTierFilter) {
      const tier = suggestion.triageTier ?? "untriaged";
      if (!triageTierFilterSet.has(tier)) {
        return false;
      }
    }

    return true;
  });

  if (params.sort === "triage") {
    const grouped = new Map<SuggestionTierFilter, TaskSuggestion[]>();
    for (const suggestion of filtered) {
      const key = suggestion.triageTier ?? "untriaged";
      const existing = grouped.get(key) ?? [];
      existing.push(suggestion);
      grouped.set(key, existing);
    }

    return [
      ...(grouped.get("critical") ?? []),
      ...(grouped.get("should-do") ?? []),
      ...(grouped.get("nice-to-have") ?? []),
      ...(grouped.get("untriaged") ?? []),
    ];
  }

  const dateSort: Exclude<SuggestionSortOption, "triage"> =
    params.sort === "newest" ? "newest" : "oldest";

  return filtered.sort((left, right) =>
    compareByCreatedAtThenTitle(
      left.createdAt,
      right.createdAt,
      left.suggestedTitle || left.title,
      right.suggestedTitle || right.title,
      dateSort
    )
  );
}

function pushCountedOption(
  counts: Map<string, number>,
  labels: Map<string, string>,
  value: string,
  label: string
) {
  counts.set(value, (counts.get(value) ?? 0) + 1);
  if (!labels.has(value)) {
    labels.set(value, label);
  }
}

function mapCountsToOptions(
  counts: Map<string, number>,
  labels: Map<string, string>
): FilterOption[] {
  return Array.from(counts.entries())
    .map(([value, count]) => ({
      value,
      label: labels.get(value) ?? value,
      count,
    }))
    .sort((left, right) => left.label.localeCompare(right.label));
}

export function buildTaskAssigneeOptions(
  tasks: ExternalTask[]
): FilterOption[] {
  const counts = new Map<string, number>();
  const labels = new Map<string, string>();

  for (const task of tasks) {
    const value = buildTaskAssigneeValue(task);
    const label = task.assigneeName?.trim() || "Unassigned";
    pushCountedOption(counts, labels, value, label);
  }

  return mapCountsToOptions(counts, labels);
}

export function buildSuggestionAssigneeOptions(
  suggestions: TaskSuggestion[]
): FilterOption[] {
  const counts = new Map<string, number>();
  const labels = new Map<string, string>();

  for (const suggestion of suggestions) {
    const value = buildSuggestionAssigneeValue(suggestion);
    const label = suggestion.suggestedAssigneeName?.trim() || "Unassigned";
    pushCountedOption(counts, labels, value, label);
  }

  return mapCountsToOptions(counts, labels);
}
