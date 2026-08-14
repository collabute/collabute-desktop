import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Add01Icon,
  LinerIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { useMemo, useState } from "react";
import { cn } from "@renderer/lib/utils";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { PageScrollLayout } from "@renderer/components/layout/page-container";
import { Tabs, type TabItem } from "@renderer/components/ui/tabs";
import { Button } from "@renderer/components/ui/button";
import type { RecordingState, Schedule, ScheduleKind, ScheduleSource } from "@shared/types";
import type { RedirectToHomeChatHandler } from "@renderer/features/chat/lib/redirect-home-chat";
import {
  CUSTOM_ROUTINE_PROMPT,
  buildTryNowPrompt,
  type RoutineDefinition,
} from "@renderer/features/schedules/lib/routines";
import { useSchedules } from "@renderer/features/schedules/hooks/use-schedule-queries";
import { RoutineGallery } from "./routine-gallery";
import { RoutineSheet } from "./routine-sheet";
import { ScheduleListRow } from "./schedule-list-row";
import { SchedulesAiBar } from "./schedules-ai-bar";

type StatusFilter = "all" | "active" | "paused" | "completed" | "failed";
type KindFilter = "all" | ScheduleKind;
type SourceFilter = "all" | ScheduleSource;

interface SchedulesViewProps {
  onSelectSchedule: (scheduleId: string) => void;
  onAskInChat: (prompt: string) => void;
  onCreateSchedule?: () => void;
  onRedirectToHomeChat?: RedirectToHomeChatHandler;
  recording?: RecordingState | null;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
  searchQuery?: string;
}

const STATUS_TABS: TabItem<StatusFilter>[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "paused", label: "Paused" },
  { id: "completed", label: "Completed" },
  { id: "failed", label: "Failed" },
];

function filterSchedules(
  schedules: Schedule[],
  statusFilter: StatusFilter,
  kindFilter: KindFilter,
  sourceFilter: SourceFilter,
  query: string
): Schedule[] {
  const normalizedQuery = query.trim().toLowerCase();

  return schedules.filter((schedule) => {
    if (statusFilter !== "all" && schedule.status !== statusFilter) {
      return false;
    }
    if (kindFilter !== "all" && schedule.kind !== kindFilter) {
      return false;
    }
    if (sourceFilter !== "all" && schedule.source !== sourceFilter) {
      return false;
    }
    if (!normalizedQuery) return true;
    return (
      schedule.name.toLowerCase().includes(normalizedQuery) ||
      schedule.prompt.toLowerCase().includes(normalizedQuery)
    );
  });
}

function sortSchedules(schedules: Schedule[]): Schedule[] {
  return [...schedules].sort((a, b) => {
    const statusOrder = (status: string) => {
      if (status === "active") return 0;
      if (status === "paused") return 1;
      if (status === "failed") return 2;
      return 3;
    };
    const statusDiff = statusOrder(a.status) - statusOrder(b.status);
    if (statusDiff !== 0) return statusDiff;

    const aNext = a.nextRunAt ? new Date(a.nextRunAt).getTime() : Infinity;
    const bNext = b.nextRunAt ? new Date(b.nextRunAt).getTime() : Infinity;
    if (aNext !== bNext) return aNext - bNext;

    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

function FilterChip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-md px-2 py-0.5 text-[11px] transition-colors",
        active
          ? "bg-muted text-foreground"
          : "text-muted-foreground hover:text-foreground"
      )}
    >
      {label}
    </button>
  );
}

export function SchedulesView({
  onSelectSchedule,
  onAskInChat,
  onRedirectToHomeChat,
  recording,
  onStartRecording,
  onStopRecording,
  searchQuery = "",
}: SchedulesViewProps) {
  const { data: schedules = [], isLoading, isError, refetch } = useSchedules();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [localSearch, setLocalSearch] = useState("");
  const [browseOpen, setBrowseOpen] = useState(false);
  const [selectedRoutine, setSelectedRoutine] =
    useState<RoutineDefinition | null>(null);

  const effectiveQuery = searchQuery || localSearch;
  const hasSchedules = schedules.length > 0;

  const filteredSchedules = useMemo(
    () =>
      sortSchedules(
        filterSchedules(
          schedules,
          statusFilter,
          kindFilter,
          sourceFilter,
          effectiveQuery
        )
      ),
    [schedules, statusFilter, kindFilter, sourceFilter, effectiveQuery]
  );

  const handleSelectRoutine = (routine: RoutineDefinition) => {
    setSelectedRoutine(routine);
  };

  const handleTryNow = (routine: RoutineDefinition) => {
    setSelectedRoutine(null);
    onAskInChat(buildTryNowPrompt(routine));
  };

  if (isLoading) {
    return (
      <PageScrollLayout contentClassName="py-6 space-y-4">
        <div className="flex flex-col items-center justify-center py-20">
          <HugeiconsIcon
            icon={LinerIcon}
            size={24}
            className="animate-spin text-muted-foreground"
          />
          <p className="mt-2 text-[13px] text-muted-foreground">Loading…</p>
        </div>
      </PageScrollLayout>
    );
  }

  if (isError) {
    return (
      <PageScrollLayout contentClassName="py-6 space-y-4">
        <InlineNotice tone="error">
          <p className="font-medium">Could not load routines</p>
          <Button
            size="sm"
            variant="outline"
            className="mt-2"
            onClick={() => void refetch()}
          >
            Try again
          </Button>
        </InlineNotice>
      </PageScrollLayout>
    );
  }

  const sheet = (
    <RoutineSheet
      routine={selectedRoutine}
      open={selectedRoutine !== null}
      onOpenChange={(open) => {
        if (!open) setSelectedRoutine(null);
      }}
      onTryNow={handleTryNow}
      onStarted={onSelectSchedule}
    />
  );

  if (!hasSchedules) {
    return (
      <PageScrollLayout contentClassName="py-6 space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-base font-medium text-foreground">Routines</h1>
            <p className="max-w-md text-[13px] leading-relaxed text-muted-foreground">
              Packaged ways of working. Try one on your data, then start it.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="shrink-0"
            onClick={() => onAskInChat(CUSTOM_ROUTINE_PROMPT)}
          >
            <HugeiconsIcon icon={Add01Icon} size={14} className="mr-1.5" />
            Custom
          </Button>
        </div>
        <RoutineGallery
          onSelectRoutine={handleSelectRoutine}
          onTryNow={handleTryNow}
          onStarted={onSelectSchedule}
        />
        {sheet}
      </PageScrollLayout>
    );
  }

  return (
    <div className="relative h-full">
    <PageScrollLayout contentClassName="py-6 space-y-4 pb-24">
      <div className="flex items-center justify-between gap-3">
        <Tabs
          tabs={STATUS_TABS}
          activeTab={statusFilter}
          onChange={setStatusFilter}
          ariaLabel="Routine status filters"
          className="min-w-0 flex-1"
        />
        <div className="flex shrink-0 items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setBrowseOpen((current) => !current)}
          >
            {browseOpen ? "Your routines" : "Browse"}
          </Button>
          <Button
            size="sm"
            onClick={() => onAskInChat(CUSTOM_ROUTINE_PROMPT)}
          >
            <HugeiconsIcon icon={Add01Icon} size={14} className="mr-1.5" />
            Custom
          </Button>
        </div>
      </div>

      {browseOpen ? (
        <RoutineGallery
          onSelectRoutine={handleSelectRoutine}
          onTryNow={handleTryNow}
          onStarted={onSelectSchedule}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            {!searchQuery ? (
              <div className="relative min-w-[200px] max-w-xs flex-1">
                <HugeiconsIcon
                  icon={Search01Icon}
                  size={14}
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  type="search"
                  value={localSearch}
                  onChange={(event) => setLocalSearch(event.target.value)}
                  placeholder="Search…"
                  className={cn(
                    "h-8 w-full rounded-md border border-border/70 bg-muted/20 pl-8 pr-2.5",
                    "text-[13px] text-foreground placeholder:text-muted-foreground",
                    "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  )}
                />
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted/30 px-1 py-0.5">
              <FilterChip
                active={kindFilter === "all" && sourceFilter === "all"}
                label="All"
                onClick={() => {
                  setKindFilter("all");
                  setSourceFilter("all");
                }}
              />
              <FilterChip
                active={kindFilter === "RECURRING"}
                label="Recurring"
                onClick={() =>
                  setKindFilter((current) =>
                    current === "RECURRING" ? "all" : "RECURRING"
                  )
                }
              />
              <FilterChip
                active={kindFilter === "ONE_SHOT"}
                label="One-shot"
                onClick={() =>
                  setKindFilter((current) =>
                    current === "ONE_SHOT" ? "all" : "ONE_SHOT"
                  )
                }
              />
              <FilterChip
                active={sourceFilter === "chat"}
                label="Chat"
                onClick={() =>
                  setSourceFilter((current) =>
                    current === "chat" ? "all" : "chat"
                  )
                }
              />
              <FilterChip
                active={sourceFilter === "meeting"}
                label="Meeting"
                onClick={() =>
                  setSourceFilter((current) =>
                    current === "meeting" ? "all" : "meeting"
                  )
                }
              />
            </div>
          </div>

          {filteredSchedules.length === 0 ? (
            <EmptyState
              variant="compact"
              description="No routines match these filters."
            />
          ) : (
            <section className="space-y-2">
              <h2 className="text-label px-1">
                {filteredSchedules.length}{" "}
                {filteredSchedules.length === 1 ? "routine" : "routines"}
              </h2>
              <div className="divide-y divide-border/60 rounded-xl border border-border/60 bg-card/20">
                {filteredSchedules.map((schedule) => (
                  <ScheduleListRow
                    key={schedule.id}
                    schedule={schedule}
                    onClick={() => onSelectSchedule(schedule.id)}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
      {sheet}
    </PageScrollLayout>
      {onRedirectToHomeChat ? (
        <SchedulesAiBar
          onRedirectToHomeChat={onRedirectToHomeChat}
          recording={recording}
          onStartRecording={onStartRecording}
          onStopRecording={onStopRecording}
        />
      ) : null}
    </div>
  );
}
