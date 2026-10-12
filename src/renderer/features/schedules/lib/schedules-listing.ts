import type { Schedule, ScheduleStatus } from "@shared/types";
import { t } from "@renderer/lib/i18n";

export type ScheduleStatusFilter = "all" | "active" | "paused" | "completed";

export type ScheduleSortOption = "next_run" | "last_run" | "name" | "newest";

export function applyScheduleFiltersAndSort(
  schedules: Schedule[],
  options: {
    statusFilter: ScheduleStatusFilter;
    search: string;
    sort: ScheduleSortOption;
  }
): Schedule[] {
  const needle = options.search.trim().toLowerCase();

  const filtered = schedules.filter((schedule) => {
    if (options.statusFilter !== "all") {
      if (options.statusFilter === "active" && schedule.status !== "active") {
        return false;
      }
      if (options.statusFilter === "paused" && schedule.status !== "paused") {
        return false;
      }
      if (
        options.statusFilter === "completed" &&
        schedule.status !== "completed" &&
        schedule.status !== "failed"
      ) {
        return false;
      }
    }

    if (!needle) return true;
    return (
      schedule.name.toLowerCase().includes(needle) ||
      schedule.prompt.toLowerCase().includes(needle)
    );
  });

  const toTs = (value: string | null | undefined): number => {
    if (!value) return 0;
    const ts = new Date(value).getTime();
    return Number.isNaN(ts) ? 0 : ts;
  };

  return [...filtered].sort((a, b) => {
    switch (options.sort) {
      case "name":
        return a.name.localeCompare(b.name);
      case "last_run":
        return toTs(b.lastRunAt) - toTs(a.lastRunAt);
      case "newest":
        return toTs(b.createdAt) - toTs(a.createdAt);
      case "next_run":
      default: {
        const aNext = toTs(a.nextRunAt);
        const bNext = toTs(b.nextRunAt);
        if (aNext === 0 && bNext === 0) {
          return toTs(b.createdAt) - toTs(a.createdAt);
        }
        if (aNext === 0) return 1;
        if (bNext === 0) return -1;
        return aNext - bNext;
      }
    }
  });
}

export function countByStatus(
  schedules: Schedule[]
): Record<ScheduleStatusFilter, number> {
  const counts: Record<ScheduleStatusFilter, number> = {
    all: schedules.length,
    active: 0,
    paused: 0,
    completed: 0,
  };

  for (const schedule of schedules) {
    if (schedule.status === "active") counts.active += 1;
    else if (schedule.status === "paused") counts.paused += 1;
    else if (schedule.status === "completed" || schedule.status === "failed") {
      counts.completed += 1;
    }
  }

  return counts;
}

export function scheduleStatusLabel(status: ScheduleStatus): string {
  switch (status) {
    case "active":
      return t("Active");
    case "paused":
      return t("Paused");
    case "completed":
      return t("Completed");
    case "failed":
      return t("Failed");
    default:
      return status;
  }
}

export function scheduleSourceLabel(source: Schedule["source"]): string {
  switch (source) {
    case "chat":
      return t("Chat");
    case "meeting":
      return t("Meeting");
    case "manual":
      return t("Manual");
    default:
      return source;
  }
}
