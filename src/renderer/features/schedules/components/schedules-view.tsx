import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Add01Icon, LinerIcon } from "@hugeicons/core-free-icons";
import { useMemo, useState } from "react";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { PageScrollLayout } from "@renderer/components/layout/page-container";
import { Tabs, type TabItem } from "@renderer/components/ui/tabs";
import { Button } from "@renderer/components/ui/button";
import type { RecordingState } from "@shared/types";
import type { RedirectToHomeChatHandler } from "@renderer/features/chat/lib/redirect-home-chat";
import type { RoutineDefinition } from "@renderer/features/schedules/lib/routines";
import {
  useRunScheduleNow,
  useSchedules,
} from "@renderer/features/schedules/hooks/use-schedule-queries";
import { applyScheduleFiltersAndSort } from "@renderer/features/schedules/lib/schedules-listing";
import { RoutineGallery } from "./routine-gallery";
import { RoutineSheet } from "./routine-sheet";
import { ScheduleListRow } from "./schedule-list-row";
import { SchedulesAiBar } from "./schedules-ai-bar";

type RoutinesTab = "discover" | "yours";

interface SchedulesViewProps {
  onSelectSchedule: (scheduleId: string) => void;
  onAskInChat?: (prompt: string) => void;
  onCreateSchedule?: () => void;
  onRedirectToHomeChat?: RedirectToHomeChatHandler;
  recording?: RecordingState | null;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
  searchQuery?: string;
}

const ROUTINES_TABS: TabItem<RoutinesTab>[] = [
  { id: "discover", label: "Discover" },
  { id: "yours", label: "Yours" },
];

export function SchedulesView({
  onSelectSchedule,
  onCreateSchedule,
  onRedirectToHomeChat,
  recording,
  onStartRecording,
  onStopRecording,
  searchQuery = "",
}: SchedulesViewProps) {
  const { data: schedules = [], isLoading, isError, refetch } = useSchedules();
  const runNow = useRunScheduleNow();
  const [tabOverride, setTabOverride] = useState<RoutinesTab | null>(null);
  const [selectedRoutine, setSelectedRoutine] =
    useState<RoutineDefinition | null>(null);

  const hasSchedules = schedules.length > 0;
  const activeTab = tabOverride ?? (hasSchedules ? "yours" : "discover");

  const yours = useMemo(
    () =>
      applyScheduleFiltersAndSort(schedules, {
        statusFilter: "all",
        search: searchQuery,
        sort: "next_run",
      }),
    [schedules, searchQuery]
  );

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

  return (
    <div className="relative h-full">
      <PageScrollLayout contentClassName="py-6 space-y-6 pb-24">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-base font-medium text-foreground">Routines</h1>
            <p className="max-w-md text-[13px] leading-relaxed text-muted-foreground">
              Run a brief on your week, then keep the ones you want again.
            </p>
          </div>
          {onCreateSchedule ? (
            <Button
              size="sm"
              variant="outline"
              className="shrink-0"
              onClick={onCreateSchedule}
            >
              <HugeiconsIcon icon={Add01Icon} size={14} className="mr-1.5" />
              New
            </Button>
          ) : null}
        </div>

        <Tabs
          tabs={ROUTINES_TABS.map((tab) =>
            tab.id === "yours"
              ? { ...tab, badge: hasSchedules ? schedules.length : undefined }
              : tab
          )}
          activeTab={activeTab}
          onChange={setTabOverride}
          ariaLabel="Routines"
        />

        {activeTab === "discover" ? (
          <RoutineGallery onSelectRoutine={setSelectedRoutine} />
        ) : yours.length === 0 ? (
          <EmptyState
            variant="compact"
            description={
              searchQuery
                ? "No routines match this search."
                : "Nothing running yet. Run one from Discover, then keep it."
            }
            action={
              searchQuery
                ? undefined
                : {
                    label: "Browse Discover",
                    onClick: () => setTabOverride("discover"),
                  }
            }
          />
        ) : (
          <section className="space-y-2">
            <div className="divide-y divide-border/60 rounded-xl border border-border/60 bg-card/20">
              {yours.map((schedule) => (
                <ScheduleListRow
                  key={schedule.id}
                  schedule={schedule}
                  onClick={() => onSelectSchedule(schedule.id)}
                  onRunNow={(scheduleId) => runNow.mutate(scheduleId)}
                  isRunning={
                    runNow.isPending && runNow.variables === schedule.id
                  }
                />
              ))}
            </div>
          </section>
        )}

        <RoutineSheet
          routine={selectedRoutine}
          open={selectedRoutine !== null}
          onOpenChange={(open) => {
            if (!open) setSelectedRoutine(null);
          }}
          onStarted={onSelectSchedule}
        />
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
