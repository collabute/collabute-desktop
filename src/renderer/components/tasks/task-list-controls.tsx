import { HugeiconsIcon, MagnifyingGlassIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon, SlidersHorizontalIcon } from "@hugeicons/core-free-icons";
import type { RefObject } from "react";
import type {
  NormalizedTaskPriority,
  NormalizedTaskStatus,
} from "../../../shared/types";
import { cn } from "../../lib/utils";
import { Button, buttonVariants } from "../ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import type {
  FilterOption,
  SuggestionAdvancedFilters,
  SuggestionSortOption,
  SuggestionTierFilter,
  TaskAdvancedFilters,
  TaskSortOption,
} from "./tasks-listing";

export type TaskStatusFilter = "all" | NormalizedTaskStatus;

const TASK_FILTERS: { value: TaskStatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "BACKLOG", label: "Backlog" },
  { value: "TODO", label: "To Do" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "IN_REVIEW", label: "In Review" },
  { value: "DONE", label: "Done" },
  { value: "CANCELLED", label: "Cancelled" },
];

const TASK_SORT_OPTIONS: { value: TaskSortOption; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
];

const SUGGESTION_SORT_OPTIONS: {
  value: SuggestionSortOption;
  label: string;
}[] = [
  { value: "triage", label: "Triage" },
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
];

const PRIORITY_OPTIONS: { value: NormalizedTaskPriority; label: string }[] = [
  { value: "URGENT", label: "Urgent" },
  { value: "HIGH", label: "High" },
  { value: "MEDIUM", label: "Medium" },
  { value: "LOW", label: "Low" },
  { value: "NONE", label: "None" },
];

const TRIAGE_OPTIONS: { value: SuggestionTierFilter; label: string }[] = [
  { value: "critical", label: "Critical" },
  { value: "should-do", label: "Should Do" },
  { value: "nice-to-have", label: "Nice to Have" },
  { value: "untriaged", label: "Untriaged" },
];

interface TasksTabControlsProps {
  taskFilter: TaskStatusFilter;
  onTaskFilterChange: (filter: TaskStatusFilter) => void;
  taskSort: TaskSortOption;
  onTaskSortChange: (sort: TaskSortOption) => void;
  taskTodayOnly: boolean;
  onTaskTodayToggle: () => void;
  taskAdvancedFilters: TaskAdvancedFilters;
  onTaskAdvancedFiltersChange: (filters: TaskAdvancedFilters) => void;
  taskAssigneeOptions: FilterOption[];
  taskSearch: string;
  onTaskSearchChange: (value: string) => void;
  isSearchExpanded: boolean;
  onTaskSearchExpandedChange: (expanded: boolean) => void;
  taskSearchInputRef: RefObject<HTMLInputElement>;
}

interface SuggestionsTabControlsProps {
  suggestionSort: SuggestionSortOption;
  onSuggestionSortChange: (sort: SuggestionSortOption) => void;
  suggestionTodayOnly: boolean;
  onSuggestionTodayToggle: () => void;
  suggestionAdvancedFilters: SuggestionAdvancedFilters;
  onSuggestionAdvancedFiltersChange: (
    filters: SuggestionAdvancedFilters
  ) => void;
  suggestionAssigneeOptions: FilterOption[];
}

interface ActiveFilterPill {
  key: string;
  label: string;
  onRemove: () => void;
}

interface ActiveFilterPillsProps {
  pills: ActiveFilterPill[];
  onClearAll: () => void;
}

function toggleInList<T extends string>(values: T[], value: T): T[] {
  if (values.includes(value)) return values.filter((item) => item !== value);
  return [...values, value];
}

function countTaskActiveFilters(
  filters: TaskAdvancedFilters,
  todayOnly: boolean
): number {
  let count = filters.priorities.length + filters.assignees.length;
  if (todayOnly) count += 1;
  return count;
}

function countSuggestionActiveFilters(
  filters: SuggestionAdvancedFilters,
  todayOnly: boolean
): number {
  let count =
    filters.priorities.length +
    filters.assignees.length +
    filters.triageTiers.length;
  if (todayOnly) count += 1;
  return count;
}

function CheckboxRow({
  id,
  label,
  checked,
  onChange,
  count,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: () => void;
  count?: number;
}) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5 hover:bg-muted"
    >
      <span className="text-xs text-foreground">{label}</span>
      <span className="ml-3 flex items-center gap-2">
        {typeof count === "number" && (
          <span className="text-[10px] text-muted-foreground">{count}</span>
        )}
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={onChange}
          className="h-3.5 w-3.5 rounded border-border bg-transparent"
        />
      </span>
    </label>
  );
}

export function ActiveFilterPills({
  pills,
  onClearAll,
}: ActiveFilterPillsProps) {
  if (pills.length === 0) return null;

  return (
    <div className="flex items-center justify-between gap-2 px-2 pb-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {pills.map((pill) => (
          <Button
            key={pill.key}
            type="button"
            variant="outline"
            size="xs"
            onClick={pill.onRemove}
            aria-label={`Remove ${pill.label} filter`}
          >
            <span>{pill.label}</span>
            <HugeiconsIcon icon={Cancel01Icon} size={10} />
          </Button>
        ))}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        onClick={onClearAll}
        className="text-muted-foreground hover:text-foreground"
      >
        Clear all
      </Button>
    </div>
  );
}

export function TasksTabControls({
  taskFilter,
  onTaskFilterChange,
  taskSort,
  onTaskSortChange,
  taskTodayOnly,
  onTaskTodayToggle,
  taskAdvancedFilters,
  onTaskAdvancedFiltersChange,
  taskAssigneeOptions,
  taskSearch,
  onTaskSearchChange,
  isSearchExpanded,
  onTaskSearchExpandedChange,
  taskSearchInputRef,
}: TasksTabControlsProps) {
  const activeFilterCount = countTaskActiveFilters(
    taskAdvancedFilters,
    taskTodayOnly
  );

  return (
    <>
      <div className="flex items-center gap-1 px-2 pb-1">
        {TASK_FILTERS.map((filter) => (
          <Button
            key={filter.value}
            type="button"
            variant="outline"
            size="default"
            onClick={() => onTaskFilterChange(filter.value)}
            className={cn(
              "transition-colors",
              taskFilter === filter.value
                ? "border-primary/40 bg-primary/10 text-primary"
                : "text-muted-foreground"
            )}
            aria-label={`Filter tasks by ${filter.label}`}
          >
            {filter.label}
          </Button>
        ))}
      </div>

      <div className="flex items-center gap-2 px-2 pb-2">
        <Button
          type="button"
          variant="outline"
          size="default"
          onClick={onTaskTodayToggle}
          className={cn(
            "transition-colors",
            taskTodayOnly
              ? "border-primary/40 bg-primary/10 text-primary"
              : "text-muted-foreground"
          )}
          aria-label="Filter tasks created today"
          aria-pressed={taskTodayOnly}
        >
          Today
        </Button>

        <div className="w-[112px]">
          <Select
            value={taskSort}
            onValueChange={(value) => onTaskSortChange(value as TaskSortOption)}
          >
            <SelectTrigger aria-label="Sort tasks">
              <SelectValue placeholder="Sort" />
            </SelectTrigger>
            <SelectContent align="start">
              {TASK_SORT_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Task filters"
              className={cn(
                buttonVariants({ variant: "outline", size: "default" }),
                "gap-1"
              )}
            >
              <HugeiconsIcon icon={SlidersHorizontalIcon} size={12} />
              Filters
              {activeFilterCount > 0 && (
                <span className="ml-0.5 rounded-full bg-muted px-1.5 py-0 text-[10px]">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[340px] p-3">
            <div className="space-y-3">
              <section>
                <p className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                  Priority
                </p>
                <div className="space-y-0.5">
                  {PRIORITY_OPTIONS.map((priority) => (
                    <CheckboxRow
                      key={priority.value}
                      id={`task-priority-${priority.value}`}
                      label={priority.label}
                      checked={taskAdvancedFilters.priorities.includes(
                        priority.value
                      )}
                      onChange={() =>
                        onTaskAdvancedFiltersChange({
                          ...taskAdvancedFilters,
                          priorities: toggleInList(
                            taskAdvancedFilters.priorities,
                            priority.value
                          ),
                        })
                      }
                    />
                  ))}
                </div>
              </section>

              <section>
                <p className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                  Assignee
                </p>
                <div className="max-h-40 space-y-0.5 overflow-y-auto">
                  {taskAssigneeOptions.length === 0 ? (
                    <p className="px-2 py-1 text-xs text-muted-foreground">
                      No assignees found
                    </p>
                  ) : (
                    taskAssigneeOptions.map((assignee) => (
                      <CheckboxRow
                        key={assignee.value}
                        id={`task-assignee-${assignee.value}`}
                        label={assignee.label}
                        checked={taskAdvancedFilters.assignees.includes(
                          assignee.value
                        )}
                        count={assignee.count}
                        onChange={() =>
                          onTaskAdvancedFiltersChange({
                            ...taskAdvancedFilters,
                            assignees: toggleInList(
                              taskAdvancedFilters.assignees,
                              assignee.value
                            ),
                          })
                        }
                      />
                    ))
                  )}
                </div>
              </section>
            </div>
          </PopoverContent>
        </Popover>

        <div
          className={cn(
            "relative h-8 overflow-hidden transition-all duration-300 ease-out",
            isSearchExpanded ? "w-52" : "w-8"
          )}
          onMouseEnter={() => {
            onTaskSearchExpandedChange(true);
            taskSearchInputRef.current?.focus();
          }}
          onMouseLeave={() => {
            if (taskSearch.length === 0) {
              taskSearchInputRef.current?.blur();
              onTaskSearchExpandedChange(false);
            }
          }}
        >
          <label
            className={cn(
              "flex h-full w-full items-center rounded-md border border-border/70 px-2",
              "transition-colors duration-200",
              isSearchExpanded
                ? "border-border bg-card"
                : "cursor-pointer border-transparent bg-card/70 hover:border-border/50 hover:bg-card"
            )}
          >
            <MagnifyingGlassIcon
              size={14}
              className="shrink-0 text-muted-foreground"
            />
            <input
              ref={taskSearchInputRef}
              type="text"
              value={taskSearch}
              onChange={(event) => onTaskSearchChange(event.target.value)}
              onFocus={() => onTaskSearchExpandedChange(true)}
              onBlur={() => {
                if (taskSearch.length === 0) {
                  onTaskSearchExpandedChange(false);
                }
              }}
              placeholder="Search tasks..."
              className={cn(
                "ml-2 h-full min-w-0 bg-transparent text-xs text-foreground placeholder:text-muted-foreground/70",
                "outline-none transition-opacity duration-200",
                isSearchExpanded
                  ? "opacity-100"
                  : "pointer-events-none opacity-0"
              )}
              aria-label="Search tasks"
            />
          </label>
        </div>
      </div>
    </>
  );
}

export function SuggestionsTabControls({
  suggestionSort,
  onSuggestionSortChange,
  suggestionTodayOnly,
  onSuggestionTodayToggle,
  suggestionAdvancedFilters,
  onSuggestionAdvancedFiltersChange,
  suggestionAssigneeOptions,
}: SuggestionsTabControlsProps) {
  const activeFilterCount = countSuggestionActiveFilters(
    suggestionAdvancedFilters,
    suggestionTodayOnly
  );

  return (
    <div className="flex items-center gap-2 px-2 pb-2">
      <Button
        type="button"
        variant="outline"
        size="default"
        onClick={onSuggestionTodayToggle}
        className={cn(
          "transition-colors",
          suggestionTodayOnly
            ? "border-primary/40 bg-primary/10 text-primary"
            : "text-muted-foreground"
        )}
        aria-label="Filter suggestions created today"
        aria-pressed={suggestionTodayOnly}
      >
        Today
      </Button>

      <div className="w-[120px]">
        <Select
          value={suggestionSort}
          onValueChange={(value) =>
            onSuggestionSortChange(value as SuggestionSortOption)
          }
        >
          <SelectTrigger aria-label="Sort suggestions">
            <SelectValue placeholder="Sort" />
          </SelectTrigger>
          <SelectContent align="start">
            {SUGGESTION_SORT_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Suggestion filters"
            className={cn(
              buttonVariants({ variant: "outline", size: "default" }),
              "gap-1"
            )}
          >
            <HugeiconsIcon icon={SlidersHorizontalIcon} size={12} />
            Filters
            {activeFilterCount > 0 && (
              <span className="ml-0.5 rounded-full bg-muted px-1.5 py-0 text-[10px]">
                {activeFilterCount}
              </span>
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[340px] p-3">
          <div className="space-y-3">
            <section>
              <p className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                Priority
              </p>
              <div className="space-y-0.5">
                {PRIORITY_OPTIONS.map((priority) => (
                  <CheckboxRow
                    key={priority.value}
                    id={`suggestion-priority-${priority.value}`}
                    label={priority.label}
                    checked={suggestionAdvancedFilters.priorities.includes(
                      priority.value
                    )}
                    onChange={() =>
                      onSuggestionAdvancedFiltersChange({
                        ...suggestionAdvancedFilters,
                        priorities: toggleInList(
                          suggestionAdvancedFilters.priorities,
                          priority.value
                        ),
                      })
                    }
                  />
                ))}
              </div>
            </section>

            <section>
              <p className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                Assignee
              </p>
              <div className="max-h-36 space-y-0.5 overflow-y-auto">
                {suggestionAssigneeOptions.length === 0 ? (
                  <p className="px-2 py-1 text-xs text-muted-foreground">
                    No assignees found
                  </p>
                ) : (
                  suggestionAssigneeOptions.map((assignee) => (
                    <CheckboxRow
                      key={assignee.value}
                      id={`suggestion-assignee-${assignee.value}`}
                      label={assignee.label}
                      checked={suggestionAdvancedFilters.assignees.includes(
                        assignee.value
                      )}
                      count={assignee.count}
                      onChange={() =>
                        onSuggestionAdvancedFiltersChange({
                          ...suggestionAdvancedFilters,
                          assignees: toggleInList(
                            suggestionAdvancedFilters.assignees,
                            assignee.value
                          ),
                        })
                      }
                    />
                  ))
                )}
              </div>
            </section>

            <section>
              <p className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                Tier
              </p>
              <div className="space-y-0.5">
                {TRIAGE_OPTIONS.map((tier) => (
                  <CheckboxRow
                    key={tier.value}
                    id={`suggestion-tier-${tier.value}`}
                    label={tier.label}
                    checked={suggestionAdvancedFilters.triageTiers.includes(
                      tier.value
                    )}
                    onChange={() =>
                      onSuggestionAdvancedFiltersChange({
                        ...suggestionAdvancedFilters,
                        triageTiers: toggleInList(
                          suggestionAdvancedFilters.triageTiers,
                          tier.value
                        ),
                      })
                    }
                  />
                ))}
              </div>
            </section>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
