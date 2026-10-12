import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Add01Icon } from "@hugeicons/core-free-icons";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { PageScrollLayout } from "@renderer/components/layout/page-container";
import { Tabs, type TabItem } from "@renderer/components/ui/tabs";
import type { RecordingState } from "@shared/types";
import type { RedirectToHomeChatHandler } from "@renderer/features/chat/lib/redirect-home-chat";
import type { RoutineDefinition } from "@renderer/features/schedules/lib/routines";
import {
  useRunScheduleNow,
  useSchedules,
} from "@renderer/features/schedules/hooks/use-schedule-queries";
import { applyScheduleFiltersAndSort } from "@renderer/features/schedules/lib/schedules-listing";
import { formatScheduleNextRunSentence } from "@renderer/features/schedules/lib/schedule-display";
import { t } from "@renderer/lib/i18n";
import { RoutineGallery } from "./routine-gallery";
import { RoutineSheet } from "./routine-sheet";
import { ScheduleListRow } from "./schedule-list-row";
import { FloatingAskBar } from "@renderer/features/chat/components/floating-ask-bar";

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
  { id: "discover", label: t("Discover") },
  { id: "yours", label: t("Yours") },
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

  const nextUp = yours[0];
  const headline = hasSchedules
    ? [
        schedules.length === 1
          ? t("1 routine running")
          : t("{count} routines running", { count: schedules.length }),
        nextUp ? formatScheduleNextRunSentence(nextUp) : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : t(
        "Pick a brief below. It runs on your schedule and lands where you want it."
      );
  const [emptyBefore, emptyAfter = ""] = t("No routines {yet}").split("{yet}");

  const header = (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div>
        <h1 className="headline-arrive font-display text-[38px] leading-[1.02] tracking-[-0.03em] text-foreground">
          {t("Routines.")}
          <em className="block font-light italic">
            {t("Briefs that run themselves.")}
          </em>
        </h1>
        <p className="headline-arrive-sub mt-3 max-w-lg text-[13.5px] text-muted-foreground">
          {headline}
        </p>
      </div>
      {onCreateSchedule ? (
        <button
          type="button"
          onClick={onCreateSchedule}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border px-4 text-[12.5px] font-medium text-foreground transition-colors hover:border-foreground/25 hover:bg-foreground/[0.03]"
        >
          <HugeiconsIcon icon={Add01Icon} size={14} />
          {t("New routine")}
        </button>
      ) : null}
    </header>
  );

  if (isLoading) {
    return (
      <PageScrollLayout contentClassName="max-w-[1000px] space-y-0 pt-10 sm:pt-12">
        {header}
        <div
          aria-label={t("Loading your routines")}
          className="mt-10 grid grid-cols-1 gap-4 @[480px]/page:grid-cols-2 @[720px]/page:grid-cols-3"
        >
          {[0, 1, 2].map((card) => (
            <div
              key={card}
              className="overflow-hidden rounded-[18px] border border-border bg-card"
            >
              <div className="aspect-[16/10] ui-skeleton rounded-none" />
              <div className="space-y-2 p-4">
                <span className="block h-3 w-2/3 rounded-full ui-skeleton" />
                <span className="block h-2.5 w-full rounded-full ui-skeleton" />
              </div>
            </div>
          ))}
        </div>
      </PageScrollLayout>
    );
  }

  if (isError && schedules.length === 0) {
    return (
      <PageScrollLayout contentClassName="max-w-[1000px] space-y-0 pt-10 sm:pt-12">
        {header}
        <RoutinesMessage
          title={t("Couldn't load your routines.")}
          body={t("Check your connection, then try again.")}
          action={
            <button
              type="button"
              onClick={() => void refetch()}
              className="mt-5 inline-flex h-8 items-center rounded-full border border-border px-4 text-[12.5px] font-medium text-foreground transition-colors hover:border-foreground/25"
            >
              {t("Try again")}
            </button>
          }
        />
      </PageScrollLayout>
    );
  }

  return (
    <div className="relative h-full">
      <PageScrollLayout contentClassName="max-w-[1000px] space-y-0 pb-28 pt-10 sm:pt-12">
        {header}

        <div
          className="home-rise mb-7 mt-7"
          style={{ "--home-rise-delay": "220ms" } as CSSProperties}
        >
          <Tabs
            tabs={ROUTINES_TABS.map((tab) =>
              tab.id === "yours"
                ? { ...tab, badge: hasSchedules ? schedules.length : undefined }
                : tab
            )}
            activeTab={activeTab}
            onChange={setTabOverride}
            ariaLabel={t("Routines")}
            variant="pill"
            showTrack={false}
          />
        </div>

        <div
          className="home-rise"
          style={{ "--home-rise-delay": "300ms" } as CSSProperties}
        >
          {activeTab === "discover" ? (
            <RoutineGallery onSelectRoutine={setSelectedRoutine} />
          ) : yours.length === 0 ? (
            <RoutinesMessage
              title={
                searchQuery ? (
                  t("No routines match this search.")
                ) : (
                  <>
                    {emptyBefore}
                    <em className="font-light">{t("yet.")}</em>
                    {emptyAfter}
                  </>
                )
              }
              body={
                searchQuery
                  ? t("Try another word.")
                  : t(
                      "Pick one from Discover and your first brief arrives on its own."
                    )
              }
              action={
                searchQuery ? undefined : (
                  <button
                    type="button"
                    onClick={() => setTabOverride("discover")}
                    className="mt-5 inline-flex h-9 items-center rounded-full bg-primary px-4 text-[12.5px] font-medium text-primary-foreground transition-opacity hover:opacity-90"
                  >
                    {t("Explore routines")}
                  </button>
                )
              }
            />
          ) : (
            <section aria-label={t("Your routines")}>
              <div className="overflow-hidden rounded-[18px] border border-border bg-card">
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
        </div>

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
        <FloatingAskBar
          placeholder={t(
            "Describe a routine, e.g. every Monday brief me on open work…"
          )}
          onRedirectToHomeChat={onRedirectToHomeChat}
          recording={recording}
          onStartRecording={onStartRecording}
          onStopRecording={onStopRecording}
        />
      ) : null}
    </div>
  );
}

function RoutinesMessage({
  title,
  body,
  action,
}: {
  title: ReactNode;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-20 text-center">
      <p className="font-display text-[26px] leading-tight tracking-[-0.02em] text-foreground">
        {title}
      </p>
      <p className="mt-2 max-w-sm text-small leading-5 text-muted-foreground">
        {body}
      </p>
      {action}
    </div>
  );
}
