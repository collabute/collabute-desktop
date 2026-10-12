import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { SlidersHorizontalIcon } from "@hugeicons/core-free-icons";
import type { RefObject } from "react";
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

interface ActiveFilterPillsProps {
  pills: FilterPill[];
  onClearAll: () => void;
}

const SORT_OPTIONS: { value: MeetingSortOption; label: string }[] = [
  { value: "smart", label: t("Smart") },
  { value: "newest", label: t("Newest") },
  { value: "oldest", label: t("Oldest") },
];

const DATE_OPTIONS: { value: MeetingDateFilter; label: string }[] = [
  { value: "all", label: t("All dates") },
  { value: "today", label: t("Today") },
  { value: "last_7_days", label: t("Last 7 days") },
  { value: "last_30_days", label: t("Last 30 days") },
  { value: "upcoming", label: t("Upcoming only") },
];

const TASK_OPTIONS: { value: MeetingTaskFilter; label: string }[] = [
  { value: "all", label: t("All meetings") },
  { value: "with_tasks", label: t("With tasks") },
  { value: "without_tasks", label: t("Without tasks") },
];

function toggleInList(values: string[], value: string): string[] {
  if (values.includes(value)) return values.filter((item) => item !== value);
  return [...values, value];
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
        className={chipClassName(isTodayActive ? "active" : "idle")}
        aria-label={t("Filter meetings for today")}
        aria-pressed={isTodayActive}
      >
        {t("Today")}
      </button>

      <button
        type="button"
        onClick={() =>
          onFiltersChange({
            ...filters,
            task: isWithTasksActive ? "all" : "with_tasks",
          })
        }
        className={chipClassName(isWithTasksActive ? "active" : "idle")}
        aria-label={t("Filter meetings with tasks")}
        aria-pressed={isWithTasksActive}
      >
        {t("With tasks")}
      </button>

      <Select
        value={sort}
        onValueChange={(value) => onSortChange(value as MeetingSortOption)}
      >
        <SelectTrigger
          aria-label={t("Sort meetings")}
          className={chipClassName(
            "idle",
            "w-auto justify-start gap-1.5 bg-transparent py-0 pe-2.5 text-foreground"
          )}
        >
          <span className="text-muted-foreground">{t("Sort")}</span>
          <SelectValue placeholder={t("Smart")} />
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
            aria-label={t("Meeting filters")}
            className={chipClassName(
              activeFilterCount > 0 ? "engaged" : "idle"
            )}
          >
            <HugeiconsIcon icon={SlidersHorizontalIcon} size={13} />
            {t("Filters")}
            {activeFilterCount > 0 && <ChipCount count={activeFilterCount} />}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[360px] p-3.5">
          <div className="space-y-4">
            <section className="grid grid-cols-2 gap-2.5">
              <div>
                <p className="text-eyebrow mb-2">{t("Date")}</p>
                <Select
                  value={filters.date}
                  onValueChange={(value) =>
                    onFiltersChange({
                      ...filters,
                      date: value as MeetingDateFilter,
                    })
                  }
                >
                  <SelectTrigger aria-label={t("Date filter")}>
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
                <p className="text-eyebrow mb-2">{t("Tasks")}</p>
                <Select
                  value={filters.task}
                  onValueChange={(value) =>
                    onFiltersChange({
                      ...filters,
                      task: value as MeetingTaskFilter,
                    })
                  }
                >
                  <SelectTrigger aria-label={t("Task presence filter")}>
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
              <p className="text-eyebrow mb-1.5">{t("Labels")}</p>
              <div className="max-h-32 space-y-0.5 overflow-y-auto">
                {labelOptions.length === 0 ? (
                  <p className="px-2 py-1 text-xs text-muted-foreground">
                    {t("No labels yet")}
                  </p>
                ) : (
                  labelOptions.map((option) => (
                    <FilterCheckboxRow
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
              <p className="text-eyebrow mb-1.5">{t("People")}</p>
              <div className="max-h-32 space-y-0.5 overflow-y-auto">
                {participantOptions.length === 0 ? (
                  <p className="px-2 py-1 text-xs text-muted-foreground">
                    {t("No people yet")}
                  </p>
                ) : (
                  participantOptions.map((option) => (
                    <FilterCheckboxRow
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

      <ToolbarSearchField
        value={localSearch}
        onChange={onLocalSearchChange}
        placeholder={t("Search meetings")}
        ariaLabel={t("Search meetings by keyword")}
        inputRef={searchInputRef}
        className="ms-auto w-full @[720px]/page:w-[260px]"
      />
    </div>
  );
}

export function MeetingsActiveFilterPills({
  pills,
  onClearAll,
}: ActiveFilterPillsProps) {
  return <FilterPillRow pills={pills} onClearAll={onClearAll} />;
}
