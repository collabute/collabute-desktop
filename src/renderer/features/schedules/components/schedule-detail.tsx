import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  Cancel01Icon,
  CheckmarkCircle01Icon,
  Delete02Icon,
  LinerIcon,
  PauseIcon,
  PlayIcon,
  RotateClockwiseIcon,
} from "@hugeicons/core-free-icons";
import { useMemo, useState } from "react";
import type { RecordingState, ScheduleRun } from "@shared/types";
import type { RedirectToHomeChatHandler } from "@renderer/features/chat/lib/redirect-home-chat";
import {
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
  formatRelativeTime,
  formatScheduleDelivery,
  formatScheduleSource,
  formatScheduleSpec,
  formatShortDateTime,
  formatTrustMode,
  getRunStatusToneClass,
  getScheduleKindLabel,
  getScheduleStatusLabel,
  getScheduleStatusToneClass,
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
import { ScheduleDetailAiBar } from "./schedule-detail-ai-bar";

interface ScheduleDetailProps {
  scheduleId: string;
  highlightRunId?: string | null;
  onBack: () => void;
  onDeleted?: () => void;
  onOpenMeeting?: (meetingId: string) => void;
  onRedirectToHomeChat: RedirectToHomeChatHandler;
  recording?: RecordingState | null;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
}

function groupRunsByDate(runs: ScheduleRun[]): Array<{ label: string; runs: ScheduleRun[] }> {
  const groups = new Map<string, ScheduleRun[]>();
  for (const run of runs) {
    const key = formatShortDateTime(run.scheduledFor).split(",")[0] ?? "Unknown";
    const bucket = groups.get(key) ?? [];
    bucket.push(run);
    groups.set(key, bucket);
  }
  return Array.from(groups.entries()).map(([label, bucket]) => ({
    label,
    runs: bucket,
  }));
}

function RunHistoryRow({
  run,
  highlighted = false,
}: {
  run: ScheduleRun;
  highlighted?: boolean;
}) {
  const preview = extractRunReportPreview(run.output);
  const isFailed = run.status === "failed" || run.status === "error";
  const isCompleted = run.status === "completed" || run.status === "success";

  return (
    <div
      className={cn(
        "rounded-lg border px-3 py-3",
        highlighted && "ring-2 ring-primary/40",
        isFailed ? "border-red-500/20 bg-red-500/5" : "border-border/60 bg-muted/10"
      )}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 shrink-0">
          {isCompleted ? (
            <HugeiconsIcon
              icon={CheckmarkCircle01Icon}
              size={16}
              className="text-emerald-400"
            />
          ) : isFailed ? (
            <HugeiconsIcon
              icon={Cancel01Icon}
              size={16}
              className="text-red-400"
            />
          ) : (
            <HugeiconsIcon
              icon={RotateClockwiseIcon}
              size={16}
              className="text-sky-400"
            />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p
              className={cn(
                "text-[12px] font-medium capitalize",
                getRunStatusToneClass(run.status)
              )}
            >
              {run.status}
            </p>
            <span className="text-[10px] text-muted-foreground">
              {formatShortDateTime(run.completedAt ?? run.scheduledFor)}
              {run.completedAt ? ` · ${formatRelativeTime(run.completedAt)}` : ""}
            </span>
          </div>
          {preview ? (
            <p className="line-clamp-3 whitespace-pre-wrap text-[11px] leading-relaxed text-muted-foreground">
              {preview}
            </p>
          ) : null}
          {run.error ? (
            <p className="text-[11px] text-red-400">{run.error}</p>
          ) : null}
        </div>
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
  onRedirectToHomeChat,
  recording,
  onStartRecording,
  onStopRecording,
}: ScheduleDetailProps) {
  const { data: schedule, isLoading, isError, refetch } = useSchedule(scheduleId);
  const { data: runs = [], isLoading: runsLoading } = useScheduleRuns(scheduleId);
  const updateSchedule = useUpdateSchedule();
  const runNow = useRunScheduleNow();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);

  const groupedRuns = useMemo(() => groupRunsByDate(runs), [runs]);
  const latestBrief = useMemo(() => {
    const completed = runs.filter(
      (run) => run.status === "completed" || run.status === "success"
    );
    const newest = [...completed].sort((a, b) => {
      const aTime = new Date(a.completedAt ?? a.scheduledFor).getTime();
      const bTime = new Date(b.completedAt ?? b.scheduledFor).getTime();
      return bTime - aTime;
    })[0];
    if (!newest) return null;
    const report = extractRunReport(newest.output);
    return { run: newest, report };
  }, [runs]);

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
        <p className="mt-3 text-sm text-muted-foreground">Loading routine…</p>
      </div>
    );
  }

  if (isError || !schedule) {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-8">
        <InlineNotice tone="error">
          <p className="font-medium">Could not load this routine</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              Try again
            </Button>
            <Button size="sm" variant="ghost" onClick={onBack}>
              Back to routines
            </Button>
          </div>
        </InlineNotice>
      </div>
    );
  }

  const isPaused = schedule.status === "paused";
  const cover = getRoutineThumbSrc(resolveScheduleCoverId(schedule));
  const showConfigByDefault = runs.length === 0;
  const configExpanded = showConfigByDefault || configOpen;

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-background">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <TaskDetailPageContent withAiBar>
        <div className="space-y-4 border-b border-border/60 pb-8">
          <button
            type="button"
            onClick={onBack}
            className="text-[11px] text-muted-foreground transition-colors hover:text-foreground"
          >
            ← Routines
          </button>

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted/80">
                <img
                  src={cover}
                  alt=""
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-semibold text-foreground">
                    {schedule.name}
                  </h1>
                  <Badge
                    variant="outline"
                    className={getScheduleStatusToneClass(schedule.status)}
                  >
                    {getScheduleStatusLabel(schedule.status)}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {formatScheduleSpec(schedule.scheduleSpec, schedule.timezone)}
                </p>
              </div>
            </div>

            <TaskDetailToolbar>
              <Button
                size="sm"
                variant="outline"
                disabled={runNow.isPending}
                onClick={() => runNow.mutate(schedule.id)}
              >
                Run now
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={updateSchedule.isPending}
                onClick={handleTogglePause}
              >
                <HugeiconsIcon
                  icon={isPaused ? PlayIcon : PauseIcon}
                  size={14}
                  className="mr-1.5"
                />
                {isPaused ? "Resume" : "Pause"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => setDeleteOpen(true)}
              >
                <HugeiconsIcon icon={Delete02Icon} size={14} className="mr-1.5" />
                Delete
              </Button>
            </TaskDetailToolbar>
          </div>
        </div>

        <div className="space-y-10 pt-8">
          <TaskDetailSection title="Latest brief">
            {runNow.isError ? (
              <InlineNotice tone="error" className="mb-3">
                {runNow.error instanceof Error
                  ? runNow.error.message
                  : "Couldn't run this routine"}
              </InlineNotice>
            ) : null}
            {runsLoading ? (
              <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                <HugeiconsIcon icon={LinerIcon} size={16} className="animate-spin" />
                Loading briefs…
              </div>
            ) : latestBrief?.report ? (
              <TaskDetailAccentBlock>
                <p className="mb-2 text-[11px] text-muted-foreground">
                  {formatShortDateTime(
                    latestBrief.run.completedAt ?? latestBrief.run.scheduledFor,
                    schedule.timezone
                  )}
                  {latestBrief.run.completedAt
                    ? ` · ${formatRelativeTime(latestBrief.run.completedAt)}`
                    : ""}
                </p>
                <RoutineBrief text={latestBrief.report} />
              </TaskDetailAccentBlock>
            ) : runNow.isPending ||
              runs.some(
                (run) => run.status === "pending" || run.status === "running"
              ) ? (
              <p className="text-sm text-muted-foreground">
                Running this brief…
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                No briefs yet. Run now to generate one from your week.
              </p>
            )}
          </TaskDetailSection>

          <TaskDetailSection title="History">
            {runsLoading ? (
              <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                <HugeiconsIcon icon={LinerIcon} size={16} className="animate-spin" />
                Loading runs…
              </div>
            ) : runs.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Run history will show here.
              </p>
            ) : (
              <div className="space-y-4">
                {groupedRuns.map((group) => (
                  <div key={group.label} className="space-y-2">
                    <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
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
              className="flex w-full items-center justify-between text-left"
            >
              <h2 className="text-sm font-medium text-foreground">Configuration</h2>
              <HugeiconsIcon
                icon={configExpanded ? ArrowUp01Icon : ArrowDown01Icon}
                size={14}
                className="text-muted-foreground"
              />
            </button>
            {configExpanded ? (
              <div className="space-y-6">
                <TaskDetailPropertiesList>
                  <TaskDetailPropertyRow label="Kind">
                    <span className="text-sm text-foreground">
                      {getScheduleKindLabel(schedule.kind)}
                    </span>
                  </TaskDetailPropertyRow>
                  <TaskDetailPropertyRow label="Next run">
                    <span className="text-sm text-foreground">
                      {schedule.nextRunAt
                        ? formatShortDateTime(schedule.nextRunAt, schedule.timezone)
                        : "—"}
                    </span>
                  </TaskDetailPropertyRow>
                  <TaskDetailPropertyRow label="Last run">
                    <span className="text-sm text-foreground">
                      {schedule.lastRunAt
                        ? `${formatShortDateTime(schedule.lastRunAt, schedule.timezone)} (${formatRelativeTime(schedule.lastRunAt)})`
                        : "—"}
                    </span>
                  </TaskDetailPropertyRow>
                  <TaskDetailPropertyRow label="Timezone">
                    <span className="text-sm text-foreground">
                      {schedule.timezone}
                    </span>
                  </TaskDetailPropertyRow>
                  <TaskDetailPropertyRow label="Trust">
                    <span className="text-sm text-foreground">
                      {formatTrustMode(String(schedule.trustMode))}
                    </span>
                  </TaskDetailPropertyRow>
                  <TaskDetailPropertyRow label="Delivery">
                    <span className="text-sm text-foreground">
                      {formatScheduleDelivery(schedule.delivery)}
                    </span>
                  </TaskDetailPropertyRow>
                  <TaskDetailPropertyRow label="Source">
                    {schedule.sourceMeetingId && onOpenMeeting ? (
                      <button
                        type="button"
                        className="text-sm text-foreground underline-offset-2 hover:underline"
                        onClick={() => onOpenMeeting(schedule.sourceMeetingId!)}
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
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Agent prompt
                  </p>
                  <TaskDetailAccentBlock>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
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

      <ScheduleDetailAiBar
        scheduleId={schedule.id}
        scheduleName={schedule.name}
        onRedirectToHomeChat={onRedirectToHomeChat}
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
