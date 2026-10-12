import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  Cancel01Icon,
  CheckmarkCircle01Icon,
  Clock01Icon,
  Delete02Icon,
  InboxIcon,
  LinerIcon,
  PauseIcon,
  PlayIcon,
} from "@hugeicons/core-free-icons";
import { useMemo, useState } from "react";
import type { RecordingState, ScheduleRun } from "@shared/types";
import type { RedirectToHomeChatHandler } from "@renderer/features/chat/lib/redirect-home-chat";
import {
  useCancelScheduleRun,
  useRunScheduleNow,
  useSchedule,
  useScheduleRuns,
  useUpdateSchedule,
} from "@renderer/features/schedules/hooks/use-schedule-queries";
import { resolveScheduleCoverId } from "@renderer/features/schedules/lib/routines";
import { getRoutineThumbSrc } from "@renderer/features/schedules/lib/routine-covers";
import {
  extractRunReport,
  extractRunReportPreview,
  formatHistoryGroupLabel,
  formatRelativeTime,
  formatScheduleSource,
  formatScheduleTiming,
  formatShortDateTime,
  formatTrustMode,
  getDeliveryChannels,
  getRoutineStatus,
  getRunStatusLabel,
  getRunStatusToneClass,
  getRunTimestampIso,
  getScheduleHealth,
  getScheduleKindLabel,
  getScheduleStatusLabel,
  getScheduleStatusToneClass,
  isCompletedRunStatus,
  isFailedRunStatus,
  isScheduleRunStale,
} from "@renderer/features/schedules/lib/schedule-display";
import { cn } from "@renderer/lib/utils";
import { Badge } from "@renderer/components/ui/badge";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  TaskDetailAccentBlock,
  TaskDetailPageContent,
  TaskDetailPropertiesList,
  TaskDetailPropertyRow,
  TaskDetailSection,
  TaskDetailToolbar,
} from "@renderer/features/tasks/components/task-detail-layout";
import { DeleteScheduleDialog } from "./delete-schedule-dialog";
import { RoutineBrief } from "./routine-brief";
import { RoutineStatusCard } from "./routine-status-card";
import { FloatingAskBar } from "@renderer/features/chat/components/floating-ask-bar";

interface ScheduleDetailProps {
  scheduleId: string;
  highlightRunId?: string | null;
  onBack: () => void;
  onDeleted?: () => void;
  onOpenMeeting?: (meetingId: string) => void;
  onOpenInbox?: () => void;
  onRedirectToHomeChat: RedirectToHomeChatHandler;
  recording?: RecordingState | null;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
}

function sortNewestFirst(runs: ScheduleRun[]): ScheduleRun[] {
  return [...runs].sort(
    (a, b) =>
      Date.parse(getRunTimestampIso(b)) - Date.parse(getRunTimestampIso(a))
  );
}

function groupRunsByDay(
  runs: ScheduleRun[]
): Array<{ label: string; runs: ScheduleRun[] }> {
  const groups = new Map<string, ScheduleRun[]>();
  for (const run of runs) {
    const label = formatHistoryGroupLabel(getRunTimestampIso(run));
    groups.set(label, [...(groups.get(label) ?? []), run]);
  }
  return Array.from(groups.entries()).map(([label, bucket]) => ({
    label,
    runs: bucket,
  }));
}

function RunStatusIcon({ run, stale }: { run: ScheduleRun; stale: boolean }) {
  if (isCompletedRunStatus(run.status)) {
    return (
      <HugeiconsIcon
        icon={CheckmarkCircle01Icon}
        size={16}
        className="text-success"
      />
    );
  }
  if (isFailedRunStatus(run.status)) {
    return (
      <HugeiconsIcon
        icon={Cancel01Icon}
        size={16}
        className="text-destructive"
      />
    );
  }
  if (stale) {
    return (
      <HugeiconsIcon icon={Clock01Icon} size={16} className="text-warning" />
    );
  }
  return (
    <HugeiconsIcon
      icon={LinerIcon}
      size={16}
      className="animate-spin text-muted-foreground"
    />
  );
}

function RunHistoryRow({
  run,
  highlighted = false,
}: {
  run: ScheduleRun;
  highlighted?: boolean;
}) {
  const preview = extractRunReportPreview(run.output);
  const stale = isScheduleRunStale(run);
  const timestampIso = getRunTimestampIso(run);

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-lg border border-border/60 bg-muted/10 px-3 py-3",
        highlighted && "ring-2 ring-primary/40"
      )}
    >
      <div className="mt-0.5 shrink-0" aria-hidden="true">
        <RunStatusIcon run={run} stale={stale} />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p
            className={cn(
              "text-small font-medium",
              getRunStatusToneClass(run.status, stale)
            )}
          >
            {getRunStatusLabel(run.status, stale)}
          </p>
          <time
            dateTime={timestampIso}
            title={formatShortDateTime(timestampIso)}
            className="text-caption tabular-nums text-muted-foreground"
          >
            {formatRelativeTime(timestampIso)}
          </time>
        </div>
        {preview ? (
          <p className="line-clamp-2 whitespace-pre-wrap text-meta leading-relaxed text-muted-foreground">
            {preview}
          </p>
        ) : null}
        {run.error ? (
          <p className="text-meta text-destructive">{run.error}</p>
        ) : null}
      </div>
    </div>
  );
}

export function ScheduleDetail({
  scheduleId,
  highlightRunId,
  onBack,
  onDeleted,
  onOpenMeeting,
  onOpenInbox,
  onRedirectToHomeChat,
  recording,
  onStartRecording,
  onStopRecording,
}: ScheduleDetailProps) {
  const {
    data: schedule,
    isLoading,
    isError,
    refetch,
  } = useSchedule(scheduleId);
  const { data: runs = [], isLoading: runsLoading } =
    useScheduleRuns(scheduleId);
  const updateSchedule = useUpdateSchedule();
  const runNow = useRunScheduleNow();
  const cancelRun = useCancelScheduleRun();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);

  const sortedRuns = useMemo(() => sortNewestFirst(runs), [runs]);
  const groupedRuns = useMemo(() => groupRunsByDay(sortedRuns), [sortedRuns]);
  const latestRun = sortedRuns[0] ?? null;
  const latestBrief = useMemo(() => {
    const newest = sortedRuns.find((run) => isCompletedRunStatus(run.status));
    if (!newest) return null;
    return { run: newest, report: extractRunReport(newest.output) };
  }, [sortedRuns]);
  const routineStatus = getRoutineStatus(latestRun, runNow.isPending);
  const actionError = runNow.error ?? cancelRun.error;

  const handleTogglePause = () => {
    if (!schedule) return;
    updateSchedule.mutate({
      scheduleId: schedule.id,
      input: {
        status: schedule.status === "paused" ? "active" : "paused",
      },
    });
  };

  if (isLoading) {
    return (
      <div className="flex h-full flex-col items-center justify-center">
        <HugeiconsIcon
          icon={LinerIcon}
          size={24}
          className="animate-spin text-muted-foreground"
        />
        <p className="mt-3 text-sm text-muted-foreground">
          {t("Loading routine…")}
        </p>
      </div>
    );
  }

  if (isError || !schedule) {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-8">
        <InlineNotice tone="error">
          <p className="font-medium">{t("Could not load this routine")}</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              {t("Try again")}
            </Button>
            <Button size="sm" variant="ghost" onClick={onBack}>
              {t("Back to routines")}
            </Button>
          </div>
        </InlineNotice>
      </div>
    );
  }

  const isPaused = schedule.status === "paused";
  const cover = getRoutineThumbSrc(resolveScheduleCoverId(schedule));
  const health = getScheduleHealth(schedule, latestRun);
  const timing = formatScheduleTiming(schedule);
  const channels = getDeliveryChannels(schedule.delivery);
  const configExpanded = runs.length === 0 || configOpen;
  // Questions asked here open in Home chat, tied to this routine.
  const askAboutRoutine: RedirectToHomeChatHandler = (
    message,
    attachments,
    options
  ) => {
    const trimmed = message.trim();
    if (!trimmed) return;
    void onRedirectToHomeChat(
      `Regarding my routine "${schedule.name}": ${trimmed}`,
      attachments,
      options,
      { scheduleId: schedule.id }
    );
  };

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-background">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <TaskDetailPageContent withAiBar>
          <div className="space-y-5 border-b border-border pb-8">
            <button
              type="button"
              onClick={onBack}
              className="text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <span
                aria-hidden="true"
                className="inline-block rtl:-scale-x-100"
              >
                ←
              </span>{" "}
              {t("Routines")}
            </button>

            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-muted/80">
                  <img
                    src={cover}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <h1
                      dir="auto"
                      className="font-display text-[30px] leading-[1.08] tracking-[-0.025em] text-foreground"
                    >
                      {schedule.name}
                    </h1>
                    <Badge
                      variant="outline"
                      className={cn(
                        "rounded-full",
                        getScheduleStatusToneClass(health)
                      )}
                    >
                      {getScheduleStatusLabel(health)}
                    </Badge>
                  </div>
                  <p className="font-mono text-xs text-muted-foreground">
                    {timing}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-eyebrow me-1">
                      {t("Delivers to")}
                    </span>
                    {channels.map((channel) =>
                      channel === t("Inbox") && onOpenInbox ? (
                        <button
                          key={channel}
                          type="button"
                          onClick={onOpenInbox}
                          className="inline-flex h-6 items-center gap-1 rounded-full border border-border px-2.5 text-caption font-medium text-foreground transition-colors hover:border-foreground/25 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/40"
                        >
                          <HugeiconsIcon
                            icon={InboxIcon}
                            size={12}
                            aria-hidden="true"
                          />
                          {channel}
                        </button>
                      ) : (
                        <Badge
                          key={channel}
                          variant="outline"
                          className="rounded-full"
                        >
                          {channel}
                        </Badge>
                      )
                    )}
                  </div>
                </div>
              </div>

              <TaskDetailToolbar>
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full"
                  disabled={
                    routineStatus === "queuing" || routineStatus === "preparing"
                  }
                  onClick={() => runNow.mutate(schedule.id)}
                >
                  {t("Run now")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full"
                  disabled={updateSchedule.isPending}
                  onClick={handleTogglePause}
                >
                  <HugeiconsIcon
                    icon={isPaused ? PlayIcon : PauseIcon}
                    size={14}
                    className="me-1.5"
                  />
                  {isPaused ? t("Resume") : t("Pause")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-full text-destructive hover:text-destructive"
                  onClick={() => setDeleteOpen(true)}
                >
                  <HugeiconsIcon
                    icon={Delete02Icon}
                    size={14}
                    className="me-1.5"
                  />
                  {t("Delete")}
                </Button>
              </TaskDetailToolbar>
            </div>
          </div>

          <div className="space-y-10 pt-8">
            {actionError ? (
              <InlineNotice tone="error">
                {actionError instanceof Error
                  ? actionError.message
                  : t("Couldn't update this routine")}
              </InlineNotice>
            ) : null}

            {runsLoading ? (
              <TaskDetailSection title={t("Status")}>
                <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                  <HugeiconsIcon
                    icon={LinerIcon}
                    size={16}
                    className="animate-spin"
                  />
                  {t("Loading…")}
                </div>
              </TaskDetailSection>
            ) : routineStatus ? (
              <TaskDetailSection title={t("Status")}>
                <RoutineStatusCard
                  kind={routineStatus}
                  run={latestRun}
                  timing={timing}
                  runNowPending={runNow.isPending}
                  onRunNow={() => runNow.mutate(schedule.id)}
                  dismissPending={cancelRun.isPending}
                  onDismiss={
                    latestRun
                      ? () =>
                          cancelRun.mutate({
                            scheduleId: schedule.id,
                            runId: latestRun.id,
                          })
                      : undefined
                  }
                />
              </TaskDetailSection>
            ) : null}

            {!runsLoading && latestBrief?.report ? (
              <TaskDetailSection
                title={
                  latestBrief.run.id === latestRun?.id
                    ? t("Latest brief")
                    : t("Previous brief")
                }
              >
                <TaskDetailAccentBlock>
                  <time
                    dateTime={getRunTimestampIso(latestBrief.run)}
                    title={formatShortDateTime(
                      getRunTimestampIso(latestBrief.run),
                      schedule.timezone
                    )}
                    className="mb-2 block text-caption text-muted-foreground"
                  >
                    {formatRelativeTime(getRunTimestampIso(latestBrief.run))}
                  </time>
                  <RoutineBrief text={latestBrief.report} />
                </TaskDetailAccentBlock>
              </TaskDetailSection>
            ) : null}

            <TaskDetailSection title={t("History")}>
              {runsLoading ? (
                <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                  <HugeiconsIcon
                    icon={LinerIcon}
                    size={16}
                    className="animate-spin"
                  />
                  {t("Loading runs…")}
                </div>
              ) : runs.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("Every run will be listed here.")}
                </p>
              ) : (
                <div className="space-y-4">
                  {groupedRuns.map((group) => (
                    <div key={group.label} className="space-y-2">
                      <p className="text-micro font-medium uppercase tracking-wide text-muted-foreground">
                        {group.label}
                      </p>
                      <div className="space-y-2">
                        {group.runs.map((run) => (
                          <RunHistoryRow
                            key={run.id}
                            run={run}
                            highlighted={run.id === highlightRunId}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TaskDetailSection>

            <section className="space-y-3">
              <button
                type="button"
                onClick={() => setConfigOpen((current) => !current)}
                className="flex w-full items-center justify-between text-start"
              >
                <h2 className="text-sm font-medium text-foreground">
                  {t("Configuration")}
                </h2>
                <HugeiconsIcon
                  icon={configExpanded ? ArrowUp01Icon : ArrowDown01Icon}
                  size={14}
                  className="text-muted-foreground"
                />
              </button>
              {configExpanded ? (
                <div className="space-y-6">
                  <TaskDetailPropertiesList>
                    <TaskDetailPropertyRow label={t("Kind")}>
                      <span className="text-sm text-foreground">
                        {getScheduleKindLabel(schedule.kind)}
                      </span>
                    </TaskDetailPropertyRow>
                    <TaskDetailPropertyRow label={t("Timezone")}>
                      <span className="text-sm text-foreground">
                        {schedule.timezone}
                      </span>
                    </TaskDetailPropertyRow>
                    <TaskDetailPropertyRow label={t("Trust")}>
                      <span className="text-sm text-foreground">
                        {formatTrustMode(String(schedule.trustMode))}
                      </span>
                    </TaskDetailPropertyRow>
                    <TaskDetailPropertyRow label={t("Source")}>
                      {schedule.sourceMeetingId && onOpenMeeting ? (
                        <button
                          type="button"
                          className="text-sm text-foreground underline-offset-2 hover:underline"
                          onClick={() =>
                            onOpenMeeting(schedule.sourceMeetingId!)
                          }
                        >
                          {formatScheduleSource(
                            schedule.source,
                            schedule.sourceMeetingId
                          )}
                        </button>
                      ) : (
                        <span className="text-sm text-foreground">
                          {formatScheduleSource(
                            schedule.source,
                            schedule.sourceMeetingId
                          )}
                        </span>
                      )}
                    </TaskDetailPropertyRow>
                  </TaskDetailPropertiesList>
                  <div className="space-y-2">
                    <p className="text-caption font-medium uppercase tracking-wide text-muted-foreground">
                      {t("Agent prompt")}
                    </p>
                    <TaskDetailAccentBlock>
                      <p
                        dir="auto"
                        className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90"
                      >
                        {schedule.prompt}
                      </p>
                    </TaskDetailAccentBlock>
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        </TaskDetailPageContent>
      </div>

      <FloatingAskBar
        placeholder={t("Ask about this routine…")}
        onRedirectToHomeChat={askAboutRoutine}
        recording={recording}
        onStartRecording={onStartRecording}
        onStopRecording={onStopRecording}
      />

      <DeleteScheduleDialog
        scheduleId={schedule.id}
        scheduleName={schedule.name}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDeleted={() => {
          onDeleted?.();
          onBack();
        }}
      />
    </div>
  );
}
