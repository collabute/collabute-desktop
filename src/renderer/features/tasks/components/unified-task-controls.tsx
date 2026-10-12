import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { SlidersHorizontalIcon } from "@hugeicons/core-free-icons";
import type { RefObject } from "react";
import type { NormalizedTaskPriority } from "@shared/types";
import {
  ChipCount,
  chipClassName,
  FilterCheckboxRow,
  FilterPillRow,
  ToolbarSearchField,
  type FilterPill,
} from "@renderer/components/ui/filter-chips";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@renderer/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import { t } from "@renderer/lib/i18n";
import type { FilterOption, TaskSortOption } from "./tasks-listing";

/* ─── Constants ─────────────────────────────────────────── */

const SORT_OPTIONS: { value: TaskSortOption; label: string }[] = [
  { value: "newest", label: t("Newest") },
  { value: "oldest", label: t("Oldest") },
];

const PRIORITY_OPTIONS: { value: NormalizedTaskPriority; label: string }[] = [
  { value: "URGENT", label: t("Urgent") },
  { value: "HIGH", label: t("High") },
  { value: "MEDIUM", label: t("Medium") },
  { value: "LOW", label: t("Low") },
  { value: "NONE", label: t("None") },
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

/* ─── Filter Pills ──────────────────────────────────────── */

export type ActiveFilterPill = FilterPill;

export function ActiveFilterPills({
  pills,
  onClearAll,
}: {
  pills: ActiveFilterPill[];
  onClearAll: () => void;
}) {
  return <FilterPillRow pills={pills} onClearAll={onClearAll} />;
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
  searchInputRef,
}: UnifiedTaskControlsProps) {
  const activeFilterCount = countActiveFilters(filters, todayOnly);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onTodayToggle}
        className={chipClassName(todayOnly ? "active" : "idle")}
        aria-label={t("Filter tasks created today")}
        aria-pressed={todayOnly}
      >
        {t("Today")}
      </button>

      <Select
        value={sort}
        onValueChange={(value) => onSortChange(value as TaskSortOption)}
      >
        <SelectTrigger
          aria-label={t("Sort")}
          className={chipClassName(
            "idle",
            "w-auto justify-start gap-1.5 bg-transparent py-0 pe-2.5 text-foreground"
          )}
        >
          <span className="text-muted-foreground">{t("Sort")}</span>
          <SelectValue placeholder={t("Newest")} />
        </SelectTrigger>
        <SelectContent align="start">
          {SORT_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={t("Filters")}
            className={chipClassName(
              activeFilterCount > 0 ? "engaged" : "idle"
            )}
          >
            <HugeiconsIcon icon={SlidersHorizontalIcon} size={13} />
            {t("Filters")}
            {activeFilterCount > 0 && <ChipCount count={activeFilterCount} />}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[340px] p-3.5">
          <div className="space-y-4">
            <section>
              <p className="text-eyebrow mb-1.5">{t("Priority")}</p>
              <div className="space-y-0.5">
                {PRIORITY_OPTIONS.map((priority) => (
                  <FilterCheckboxRow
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
              <p className="text-eyebrow mb-1.5">{t("Assignee")}</p>
              <div className="max-h-40 space-y-0.5 overflow-y-auto">
                {assigneeOptions.length === 0 ? (
                  <p className="px-2 py-1 text-xs text-muted-foreground">
                    {t("No assignees yet")}
                  </p>
                ) : (
                  assigneeOptions.map((assignee) => (
                    <FilterCheckboxRow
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

      <ToolbarSearchField
        value={search}
        onChange={onSearchChange}
        placeholder={t("Search tasks")}
        ariaLabel={t("Search tasks")}
        inputRef={searchInputRef}
        className="ms-auto w-full sm:w-[240px]"
      />
    </div>
  );
}
