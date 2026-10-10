import { HugeiconsIcon, MagnifyingGlassIcon } from "@renderer/lib/hugeicons";
import {
  Cancel01Icon,
  SlidersHorizontalIcon,
} from "@hugeicons/core-free-icons";
import type { RefObject } from "react";
import { cn } from "@renderer/lib/utils";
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

/** Pill chip shared by the quick filters, sort and filter triggers. */
const CHIP_CLASS =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[12.5px] font-medium outline-none transition-colors duration-[var(--motion-fast)] focus-visible:ring-2 focus-visible:ring-ring/50";
const CHIP_IDLE =
  "border-border text-muted-foreground hover:border-foreground/25 hover:text-foreground";
const CHIP_ACTIVE = "border-transparent bg-primary text-primary-foreground";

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
      className="flex cursor-pointer items-center justify-between rounded-[8px] px-2 py-1.5 hover:bg-muted"
    >
      <span className="text-xs text-foreground">{label}</span>
      <span className="ml-3 flex items-center gap-2">
        {typeof count === "number" && (
          <span className="font-mono text-[10.5px] text-muted-foreground">
            {count}
          </span>
        )}
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={onChange}
          className="h-3.5 w-3.5 rounded border-border bg-transparent accent-[var(--accent)]"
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
  searchInputRef,
}: MeetingsListControlsProps) {
  const activeFilterCount = countActiveFilters(filters);
  const isTodayActive = filters.date === "today";
  const isWithTasksActive = filters.task === "with_tasks";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() =>
          onFiltersChange({
            ...filters,
            date: isTodayActive ? "all" : "today",
          })
        }
        className={cn(CHIP_CLASS, isTodayActive ? CHIP_ACTIVE : CHIP_IDLE)}
        aria-label="Filter meetings for today"
        aria-pressed={isTodayActive}
      >
        Today
      </button>

      <button
        type="button"
        onClick={() =>
          onFiltersChange({
            ...filters,
            task: isWithTasksActive ? "all" : "with_tasks",
          })
        }
        className={cn(CHIP_CLASS, isWithTasksActive ? CHIP_ACTIVE : CHIP_IDLE)}
        aria-label="Filter meetings with tasks"
        aria-pressed={isWithTasksActive}
      >
        With tasks
      </button>

      <Select
        value={sort}
        onValueChange={(value) => onSortChange(value as MeetingSortOption)}
      >
        <SelectTrigger
          aria-label="Sort meetings"
          className={cn(
            CHIP_CLASS,
            CHIP_IDLE,
            "w-auto justify-start gap-1.5 bg-transparent py-0 pr-2.5 text-foreground"
          )}
        >
          <span className="text-muted-foreground">Sort</span>
          <SelectValue placeholder="Smart" />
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
            aria-label="Meeting filters"
            className={cn(
              CHIP_CLASS,
              activeFilterCount > 0
                ? "border-foreground/30 text-foreground"
                : CHIP_IDLE
            )}
          >
            <HugeiconsIcon icon={SlidersHorizontalIcon} size={13} />
            Filters
            {activeFilterCount > 0 && (
              <span className="-mr-1 flex size-[18px] items-center justify-center rounded-full bg-primary font-mono text-[10px] text-primary-foreground">
                {activeFilterCount}
              </span>
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[360px] p-3.5">
          <div className="space-y-4">
            <section className="grid grid-cols-2 gap-2.5">
              <div>
                <p className="text-eyebrow mb-2">Date</p>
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
                <p className="text-eyebrow mb-2">Tasks</p>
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
              <p className="text-eyebrow mb-1.5">Labels</p>
              <div className="max-h-32 space-y-0.5 overflow-y-auto">
                {labelOptions.length === 0 ? (
                  <p className="px-2 py-1 text-xs text-muted-foreground">
                    No labels yet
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
              <p className="text-eyebrow mb-1.5">People</p>
              <div className="max-h-32 space-y-0.5 overflow-y-auto">
                {participantOptions.length === 0 ? (
                  <p className="px-2 py-1 text-xs text-muted-foreground">
                    No people yet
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

      <label className="group ml-auto flex h-8 w-full min-w-0 items-center gap-2 rounded-full border border-border px-3.5 transition-colors duration-[var(--motion-fast)] focus-within:border-foreground/30 hover:border-foreground/20 @[720px]/page:w-[260px]">
        <MagnifyingGlassIcon
          size={14}
          className="shrink-0 text-muted-foreground"
        />
        <input
          ref={searchInputRef}
          type="text"
          value={localSearch}
          onChange={(event) => onLocalSearchChange(event.target.value)}
          placeholder="Search meetings"
          className="h-full min-w-0 flex-1 bg-transparent text-[12.5px] text-foreground outline-none placeholder:text-muted-foreground/80"
          aria-label="Search meetings by keyword"
        />
        {localSearch ? (
          <button
            type="button"
            onClick={() => onLocalSearchChange("")}
            aria-label="Clear search"
            className="-mr-1.5 flex size-5 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={11} />
          </button>
        ) : null}
      </label>
    </div>
  );
}

export function MeetingsActiveFilterPills({
  pills,
  onClearAll,
}: ActiveFilterPillsProps) {
  if (pills.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {pills.map((pill) => (
          <button
            key={pill.key}
            type="button"
            onClick={pill.onRemove}
            className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-muted/60 pl-3 pr-2 text-[11.5px] text-foreground transition-colors hover:border-foreground/25"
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
        className="text-[11.5px] font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        Clear all
      </button>
    </div>
  );
}
