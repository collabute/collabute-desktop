import { HugeiconsIcon, MagnifyingGlassIcon } from "@renderer/lib/hugeicons";
import {
  Cancel01Icon,
  SlidersHorizontalIcon,
} from "@hugeicons/core-free-icons";
import type { RefObject } from "react";
import type { NormalizedTaskPriority } from "@shared/types";
import { cn } from "@renderer/lib/utils";
import { Button, buttonVariants } from "@renderer/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@renderer/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import type {
  FilterOption,
  TaskSortOption,
} from "./tasks-listing";

/* ─── Constants ─────────────────────────────────────────── */

const SORT_OPTIONS: { value: TaskSortOption; label: string }[] = [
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

/* ─── Unified filters interface ─────────────────────────── */

export interface UnifiedFilters {
  priorities: NormalizedTaskPriority[];
  assignees: string[];
}

export const EMPTY_UNIFIED_FILTERS: UnifiedFilters = {
  priorities: [],
  assignees: [],
};

/* ─── Props ─────────────────────────────────────────────── */

interface UnifiedTaskControlsProps {
  sort: TaskSortOption;
  onSortChange: (sort: TaskSortOption) => void;
  todayOnly: boolean;
  onTodayToggle: () => void;
  filters: UnifiedFilters;
  onFiltersChange: (filters: UnifiedFilters) => void;
  assigneeOptions: FilterOption[];
  search: string;
  onSearchChange: (value: string) => void;
  isSearchExpanded: boolean;
  onSearchExpandedChange: (expanded: boolean) => void;
  searchInputRef: RefObject<HTMLInputElement>;
}

/* ─── Helpers ───────────────────────────────────────────── */

function toggleInList<T extends string>(values: T[], value: T): T[] {
  if (values.includes(value)) return values.filter((item) => item !== value);
  return [...values, value];
}

function countActiveFilters(
  filters: UnifiedFilters,
  todayOnly: boolean
): number {
  let count = filters.priorities.length + filters.assignees.length;
  if (todayOnly) count += 1;
  return count;
}

/* ─── Checkbox Row ──────────────────────────────────────── */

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
      <span className="text-sm text-foreground">{label}</span>
      <span className="ml-3 flex items-center gap-2">
        {typeof count === "number" && (
          <span className="text-xs text-muted-foreground">{count}</span>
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

/* ─── Filter Pills ──────────────────────────────────────── */

export interface ActiveFilterPill {
  key: string;
  label: string;
  onRemove: () => void;
}

export function ActiveFilterPills({
  pills,
  onClearAll,
}: {
  pills: ActiveFilterPill[];
  onClearAll: () => void;
}) {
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

/* ─── Main Controls Component ───────────────────────────── */

export function UnifiedTaskControls({
  sort,
  onSortChange,
  todayOnly,
  onTodayToggle,
  filters,
  onFiltersChange,
  assigneeOptions,
  search,
  onSearchChange,
  isSearchExpanded,
  onSearchExpandedChange,
  searchInputRef,
}: UnifiedTaskControlsProps) {
  const activeFilterCount = countActiveFilters(filters, todayOnly);

  return (
    <div className="flex items-center gap-2 px-2 pb-2">
      <Button
        type="button"
        variant="outline"
        size="default"
        onClick={onTodayToggle}
        className={cn(
          "transition-colors",
          todayOnly
            ? "border-primary/40 bg-primary/10 text-primary"
            : "text-muted-foreground"
        )}
        aria-label="Filter tasks created today"
        aria-pressed={todayOnly}
      >
        Today
      </Button>

      <div className="w-[112px]">
        <Select
          value={sort}
          onValueChange={(value) => onSortChange(value as TaskSortOption)}
        >
          <SelectTrigger aria-label="Sort">
            <SelectValue placeholder="Sort" />
          </SelectTrigger>
          <SelectContent align="start">
            {SORT_OPTIONS.map((option) => (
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
            aria-label="Filters"
            className={cn(
              buttonVariants({ variant: "outline", size: "default" }),
              "gap-1"
            )}
          >
            <HugeiconsIcon icon={SlidersHorizontalIcon} size={12} />
            Filters
            {activeFilterCount > 0 && (
              <span className="ml-0.5 rounded-full bg-muted px-1.5 py-0 text-[11px]">
                {activeFilterCount}
              </span>
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[340px] p-3">
          <div className="space-y-3">
            <section>
              <p className="mb-1 text-[11px] uppercase tracking-wide text-muted-foreground">
                Priority
              </p>
              <div className="space-y-0.5">
                {PRIORITY_OPTIONS.map((priority) => (
                  <CheckboxRow
                    key={priority.value}
                    id={`unified-priority-${priority.value}`}
                    label={priority.label}
                    checked={filters.priorities.includes(priority.value)}
                    onChange={() =>
                      onFiltersChange({
                        ...filters,
                        priorities: toggleInList(
                          filters.priorities,
                          priority.value
                        ),
                      })
                    }
                  />
                ))}
              </div>
            </section>

            <section>
              <p className="mb-1 text-[11px] uppercase tracking-wide text-muted-foreground">
                Assignee
              </p>
              <div className="max-h-40 space-y-0.5 overflow-y-auto">
                {assigneeOptions.length === 0 ? (
                  <p className="px-2 py-1 text-sm text-muted-foreground">
                    No assignees found
                  </p>
                ) : (
                  assigneeOptions.map((assignee) => (
                    <CheckboxRow
                      key={assignee.value}
                      id={`unified-assignee-${assignee.value}`}
                      label={assignee.label}
                      checked={filters.assignees.includes(assignee.value)}
                      count={assignee.count}
                      onChange={() =>
                        onFiltersChange({
                          ...filters,
                          assignees: toggleInList(
                            filters.assignees,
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

      {/* Search */}
      <div
        className={cn(
          "relative h-8 overflow-hidden transition-all duration-300 ease-out",
          isSearchExpanded ? "w-52" : "w-8"
        )}
        onMouseEnter={() => {
          onSearchExpandedChange(true);
          searchInputRef.current?.focus();
        }}
        onMouseLeave={() => {
          if (search.length === 0) {
            searchInputRef.current?.blur();
            onSearchExpandedChange(false);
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
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            onFocus={() => onSearchExpandedChange(true)}
            onBlur={() => {
              if (search.length === 0) {
                onSearchExpandedChange(false);
              }
            }}
            placeholder="Search tasks..."
            className={cn(
              "ml-2 h-full min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/70",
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
  );
}
