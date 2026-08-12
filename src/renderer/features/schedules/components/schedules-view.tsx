import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { HugeiconsIcon, SpinnerIcon } from "@renderer/lib/hugeicons";
import {
  Add01Icon,
  CalendarClockIcon,
  LinerIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import type { RecordingState } from "@shared/types";
import { Button } from "@renderer/components/ui/button";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { Input } from "@renderer/components/ui/input";
import { Tabs, type TabItem } from "@renderer/components/ui/tabs";
import { PageScrollLayout } from "@renderer/components/layout/page-container";
import type { RedirectToHomeChatHandler } from "@renderer/features/chat/lib/redirect-home-chat";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { SCHEDULE_EVENTS } from "@renderer/lib/analytics/events";
import { useSchedules } from "../hooks/use-schedule-queries";
import {
  applyScheduleFiltersAndSort,
  countByStatus,
  type ScheduleStatusFilter,
} from "../lib/schedules-listing";
import { ScheduleRow } from "./schedule-row";
import { SchedulesAiBar } from "./schedules-ai-bar";

interface SchedulesViewProps {
  onSelectSchedule: (scheduleId: string) => void;
  onCreateSchedule: () => void;
  onRedirectToHomeChat: RedirectToHomeChatHandler;
  recording?: RecordingState | null;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
}

const STATUS_TABS: TabItem<ScheduleStatusFilter>[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "paused", label: "Paused" },
  { id: "completed", label: "Done" },
];

export function SchedulesView({
  onSelectSchedule,
  onCreateSchedule,
  onRedirectToHomeChat,
  recording,
  onStartRecording,
  onStopRecording,
}: SchedulesViewProps) {
  const { data: schedules = [], isLoading, isError, error, refetch } =
    useSchedules();
  const [statusFilter, setStatusFilter] =
    useState<ScheduleStatusFilter>("all");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);

  useEffect(() => {
    trackEvent(SCHEDULE_EVENTS.VIEWED);
  }, []);

  const counts = useMemo(() => countByStatus(schedules), [schedules]);

  const filtered = useMemo(
    () =>
      applyScheduleFiltersAndSort(schedules, {
        statusFilter,
        search: deferredSearch,
        sort: "next_run",
      }),
    [schedules, statusFilter, deferredSearch]
  );

  const tabs = useMemo(
    () =>
      STATUS_TABS.map((tab) => ({
        ...tab,
        badge: counts[tab.id] > 0 ? counts[tab.id] : undefined,
      })),
    [counts]
  );

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-background">
      <PageScrollLayout contentClassName="pb-28">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-foreground">
              Automations
            </h1>
            <p className="text-sm text-muted-foreground">
              Scheduled agent runs that report back to your inbox.
            </p>
          </div>
          <Button size="sm" onClick={onCreateSchedule} className="shrink-0">
            <HugeiconsIcon icon={Add01Icon} size={14} className="mr-1.5" />
            New automation
          </Button>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            tabs={tabs}
            activeTab={statusFilter}
            onChange={setStatusFilter}
            ariaLabel="Filter automations"
            variant="segmented"
          />
          <div className="relative w-full sm:max-w-[220px]">
            <HugeiconsIcon
              icon={Search01Icon}
              size={14}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search…"
              className="h-8 pl-8 text-sm"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-muted-foreground">
            <SpinnerIcon size={20} className="animate-spin" />
          </div>
        ) : isError ? (
          <InlineNotice tone="error">
            <span className="flex items-center gap-2">
              {(error as Error)?.message || "Failed to load automations"}
              <button
                type="button"
                className="underline"
                onClick={() => void refetch()}
              >
                Retry
              </button>
            </span>
          </InlineNotice>
        ) : schedules.length === 0 ? (
          <EmptyState
            icon={CalendarClockIcon}
            title="No automations yet"
            description="Create one here, or ask chat: “Every Monday summarize my open tasks.”"
            action={{ label: "New automation", onClick: onCreateSchedule }}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={LinerIcon}
            title="No matching automations"
            description="Try a different filter or clear your search."
            action={
              statusFilter !== "all" || search
                ? {
                    label: "Clear filters",
                    onClick: () => {
                      setStatusFilter("all");
                      setSearch("");
                    },
                  }
                : undefined
            }
          />
        ) : (
          <div className="divide-y divide-border/60 rounded-lg border border-border/60">
            {filtered.map((schedule) => (
              <ScheduleRow
                key={schedule.id}
                schedule={schedule}
                onSelect={onSelectSchedule}
              />
            ))}
          </div>
        )}
      </PageScrollLayout>

      <SchedulesAiBar
        onRedirectToHomeChat={onRedirectToHomeChat}
        recording={recording}
        onStartRecording={onStartRecording}
        onStopRecording={onStopRecording}
      />
    </div>
  );
}
