import { HugeiconsIcon, MagnifyingGlassIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon, SlidersHorizontalIcon } from "@hugeicons/core-free-icons";
import type { RefObject } from "react";
import { cn } from "@renderer/lib/utils";
import { Button } from "@renderer/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@renderer/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import type {
  MeetingAdvancedFilters,
  MeetingDateFilter,
  MeetingFilterOption,
  MeetingSortOption,
  MeetingTaskFilter,
} from "./meetings-listing";

interface MeetingsListControlsProps {
  sort: MeetingSortOption;
  onSortChange: (sort: MeetingSortOption) => void;
  filters: MeetingAdvancedFilters;
  onFiltersChange: (filters: MeetingAdvancedFilters) => void;
  labelOptions: MeetingFilterOption[];
  participantOptions: MeetingFilterOption[];
  localSearch: string;
  onLocalSearchChange: (value: string) => void;
  isSearchExpanded: boolean;
  onSearchExpandedChange: (expanded: boolean) => void;
  searchInputRef: RefObject<HTMLInputElement>;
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

const SORT_OPTIONS: { value: MeetingSortOption; label: string }[] = [
  { value: "smart", label: "Smart" },
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
];

const DATE_OPTIONS: { value: MeetingDateFilter; label: string }[] = [
  { value: "all", label: "All dates" },
  { value: "today", label: "Today" },
  { value: "last_7_days", label: "Last 7 days" },
  { value: "last_30_days", label: "Last 30 days" },
  { value: "upcoming", label: "Upcoming only" },
];

const TASK_OPTIONS: { value: MeetingTaskFilter; label: string }[] = [
  { value: "all", label: "All meetings" },
  { value: "with_tasks", label: "With tasks" },
  { value: "without_tasks", label: "Without tasks" },
];

function toggleInList(values: string[], value: string): string[] {
  if (values.includes(value)) return values.filter((item) => item !== value);
  return [...values, value];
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

function countActiveFilters(filters: MeetingAdvancedFilters): number {
  let count = filters.labels.length + filters.participants.length;
  if (filters.date !== "all") count += 1;
  if (filters.task !== "all") count += 1;
  return count;
}

export function MeetingsListControls({
  sort,
  onSortChange,
  filters,
  onFiltersChange,
  labelOptions,
  participantOptions,
  localSearch,
  onLocalSearchChange,
  isSearchExpanded,
  onSearchExpandedChange,
  searchInputRef,
}: MeetingsListControlsProps) {
  const activeFilterCount = countActiveFilters(filters);
  const isTodayActive = filters.date === "today";
  const isWithTasksActive = filters.task === "with_tasks";

  return (
    <div className="space-y-2 border-b border-border px-1 pb-2">
      <div className="flex items-center gap-2 pt-2">
        <Button
          type="button"
          variant="outline"
          size="default"
          onClick={() =>
            onFiltersChange({
              ...filters,
              date: isTodayActive ? "all" : "today",
            })
          }
          className={cn(
            "transition-colors",
            isTodayActive
              ? "border-primary/40 bg-primary/10 text-primary"
              : "text-muted-foreground"
          )}
          aria-label="Filter meetings for today"
          aria-pressed={isTodayActive}
        >
          Today
        </Button>

        <Button
          type="button"
          variant="outline"
          size="default"
          onClick={() =>
            onFiltersChange({
              ...filters,
              task: isWithTasksActive ? "all" : "with_tasks",
            })
          }
          className={cn(
            "transition-colors",
            isWithTasksActive
              ? "border-primary/40 bg-primary/10 text-primary"
              : "text-muted-foreground"
          )}
          aria-label="Filter meetings with tasks"
          aria-pressed={isWithTasksActive}
        >
          With tasks
        </Button>

        <div className="w-[118px]">
          <Select
            value={sort}
            onValueChange={(value) => onSortChange(value as MeetingSortOption)}
          >
            <SelectTrigger aria-label="Sort meetings">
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
            <Button
              type="button"
              variant="outline"
              size="default"
              aria-label="Meeting filters"
              className="gap-1"
            >
              <HugeiconsIcon icon={SlidersHorizontalIcon} size={12} />
              Filters
              {activeFilterCount > 0 && (
                <span className="ml-0.5 rounded-full bg-muted px-1.5 py-0 text-[10px]">
                  {activeFilterCount}
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[360px] p-3">
            <div className="space-y-3">
              <section className="grid grid-cols-2 gap-2">
                <div>
                  <p className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                    Date
                  </p>
                  <Select
                    value={filters.date}
                    onValueChange={(value) =>
                      onFiltersChange({
                        ...filters,
                        date: value as MeetingDateFilter,
                      })
                    }
                  >
                    <SelectTrigger aria-label="Date filter">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="start">
                      {DATE_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <p className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                    Tasks
                  </p>
                  <Select
                    value={filters.task}
                    onValueChange={(value) =>
                      onFiltersChange({
                        ...filters,
                        task: value as MeetingTaskFilter,
                      })
                    }
                  >
                    <SelectTrigger aria-label="Task presence filter">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="start">
                      {TASK_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </section>

              <section>
                <p className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                  Labels
                </p>
                <div className="max-h-32 space-y-0.5 overflow-y-auto">
                  {labelOptions.length === 0 ? (
                    <p className="px-2 py-1 text-xs text-muted-foreground">
                      No labels found
                    </p>
                  ) : (
                    labelOptions.map((option) => (
                      <CheckboxRow
                        key={option.value}
                        id={`meeting-label-${option.value}`}
                        label={option.label}
                        count={option.count}
                        checked={filters.labels.includes(option.value)}
                        onChange={() =>
                          onFiltersChange({
                            ...filters,
                            labels: toggleInList(filters.labels, option.value),
                          })
                        }
                      />
                    ))
                  )}
                </div>
              </section>

              <section>
                <p className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                  Participants
                </p>
                <div className="max-h-32 space-y-0.5 overflow-y-auto">
                  {participantOptions.length === 0 ? (
                    <p className="px-2 py-1 text-xs text-muted-foreground">
                      No participants found
                    </p>
                  ) : (
                    participantOptions.map((option) => (
                      <CheckboxRow
                        key={option.value}
                        id={`meeting-participant-${option.value}`}
                        label={option.label}
                        count={option.count}
                        checked={filters.participants.includes(option.value)}
                        onChange={() =>
                          onFiltersChange({
                            ...filters,
                            participants: toggleInList(
                              filters.participants,
                              option.value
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
            isSearchExpanded ? "w-56" : "w-8"
          )}
          onMouseEnter={() => {
            onSearchExpandedChange(true);
            searchInputRef.current?.focus();
          }}
          onMouseLeave={() => {
            if (localSearch.length === 0) {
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
              value={localSearch}
              onChange={(event) => onLocalSearchChange(event.target.value)}
              onFocus={() => onSearchExpandedChange(true)}
              onBlur={() => {
                if (localSearch.length === 0) onSearchExpandedChange(false);
              }}
              placeholder="Search meetings..."
              className={cn(
                "ml-2 h-full min-w-0 bg-transparent text-xs text-foreground placeholder:text-muted-foreground/70",
                "outline-none transition-opacity duration-200",
                isSearchExpanded
                  ? "opacity-100"
                  : "pointer-events-none opacity-0"
              )}
              aria-label="Search meetings by keyword"
            />
          </label>
        </div>
      </div>
    </div>
  );
}

export function MeetingsActiveFilterPills({
  pills,
  onClearAll,
}: ActiveFilterPillsProps) {
  if (pills.length === 0) return null;

  return (
    <div className="flex items-center justify-between gap-2 px-2 py-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {pills.map((pill) => (
          <button
            key={pill.key}
            type="button"
            onClick={pill.onRemove}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-1 text-[11px] text-foreground hover:bg-muted/80"
            aria-label={`Remove ${pill.label} filter`}
          >
            <span>{pill.label}</span>
            <HugeiconsIcon icon={Cancel01Icon} size={10} />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={onClearAll}
        className="text-[11px] text-muted-foreground hover:text-foreground"
      >
        Clear all
      </button>
    </div>
  );
}
