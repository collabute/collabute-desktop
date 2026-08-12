import { useEffect, useMemo, useState } from "react";
import { HugeiconsIcon, SpinnerGapIcon } from "@renderer/lib/hugeicons";
import {
  Delete02Icon,
  PauseIcon,
  PlayIcon,
  Video02Icon,
} from "@hugeicons/core-free-icons";
import type { ScheduleTrustMode } from "@shared/types";
import { Button } from "@renderer/components/ui/button";
import { Input } from "@renderer/components/ui/input";
import { Textarea } from "@renderer/components/ui/textarea";
import { Switch } from "@renderer/components/ui/switch";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@renderer/components/ui/breadcrumb";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { cn } from "@renderer/lib/utils";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { SCHEDULE_EVENTS } from "@renderer/lib/analytics/events";
import {
  useDeleteSchedule,
  useRunScheduleNow,
  useSchedule,
  useScheduleRuns,
  useUpdateSchedule,
} from "../hooks/use-schedule-queries";
import {
  formatAbsoluteTime,
  formatRelativeTime,
  formatScheduleSpec,
} from "../lib/schedule-spec-format";
import {
  scheduleSourceLabel,
  scheduleStatusLabel,
} from "../lib/schedules-listing";
import { ScheduleRunHistory } from "./schedule-run-history";

interface ScheduleDetailProps {
  scheduleId: string;
  highlightRunId?: string | null;
  onBack: () => void;
  onDeleted: () => void;
  onOpenMeeting?: (meetingId: string) => void;
}

const STATUS_PILL: Record<string, string> = {
  active: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  paused: "bg-muted text-muted-foreground",
  completed: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  failed: "bg-red-500/15 text-red-600 dark:text-red-400",
};

export function ScheduleDetail({
  scheduleId,
  highlightRunId,
  onBack,
  onDeleted,
  onOpenMeeting,
}: ScheduleDetailProps) {
  const { data: schedule, isLoading, isError, error } = useSchedule(scheduleId);
  const { data: runs = [], isLoading: runsLoading } =
    useScheduleRuns(scheduleId);
  const update = useUpdateSchedule();
  const runNow = useRunScheduleNow();
  const remove = useDeleteSchedule();

  const [name, setName] = useState("");
  const [prompt, setPrompt] = useState("");
  const [trustMode, setTrustMode] =
    useState<ScheduleTrustMode>("auto_execute");
  const [deliverInbox, setDeliverInbox] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionInfo, setActionInfo] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    trackEvent(SCHEDULE_EVENTS.DETAIL_VIEWED, { scheduleId });
  }, [scheduleId]);

  useEffect(() => {
    if (!schedule) return;
    setName(schedule.name);
    setPrompt(schedule.prompt);
    setTrustMode(schedule.trustMode);
    setDeliverInbox(schedule.delivery?.inbox !== false);
  }, [schedule]);

  const meetingId = useMemo(() => {
    if (!schedule) return null;
    return (
      schedule.sourceMeetingId ??
      schedule.context?.meetingId ??
      null
    );
  }, [schedule]);

  const canRunNow =
    schedule?.status === "active" || schedule?.status === "failed";

  const saveField = async (
    input: Parameters<typeof update.mutateAsync>[0]["input"]
  ) => {
    setActionError(null);
    try {
      await update.mutateAsync({ scheduleId, input });
      trackEvent(SCHEDULE_EVENTS.UPDATED, { scheduleId });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Update failed");
    }
  };

  const handleNameBlur = () => {
    if (!schedule || name.trim() === schedule.name) return;
    if (!name.trim()) {
      setName(schedule.name);
      return;
    }
    void saveField({ name: name.trim() });
  };

  const handlePromptBlur = () => {
    if (!schedule || prompt.trim() === schedule.prompt) return;
    if (!prompt.trim()) {
      setPrompt(schedule.prompt);
      return;
    }
    void saveField({ prompt: prompt.trim() });
  };

  const handlePauseResume = async () => {
    if (!schedule) return;
    setActionError(null);
    const next = schedule.status === "paused" ? "active" : "paused";
    try {
      await update.mutateAsync({ scheduleId, input: { status: next } });
      trackEvent(
        next === "paused" ? SCHEDULE_EVENTS.PAUSED : SCHEDULE_EVENTS.RESUMED,
        { scheduleId }
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update status"
      );
    }
  };

  const handleRunNow = async () => {
    setActionError(null);
    setActionInfo(null);
    try {
      await runNow.mutateAsync(scheduleId);
      setActionInfo("Run queued. Results will appear in history shortly.");
      trackEvent(SCHEDULE_EVENTS.RUN_NOW, { scheduleId });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to run now");
    }
  };

  const handleDelete = async () => {
    setActionError(null);
    try {
      await remove.mutateAsync(scheduleId);
      trackEvent(SCHEDULE_EVENTS.DELETED, { scheduleId });
      setDeleteOpen(false);
      onDeleted();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to delete");
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <SpinnerGapIcon size={24} className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (isError || !schedule) {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 pt-8">
        <InlineNotice tone="error">
          {(error as Error)?.message || "Automation not found"}
        </InlineNotice>
        <Button variant="ghost" className="mt-4" onClick={onBack}>
          Back to Automations
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-8 px-6 pb-10 pt-8">
          <div className="space-y-6 border-b border-border/60 pb-8">
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink onClick={onBack}>Automations</BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage className="max-w-[240px] truncate">
                    {schedule.name}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>

            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-2">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={handleNameBlur}
                  className="h-auto border-transparent bg-transparent px-0 text-xl font-semibold shadow-none focus-visible:ring-0"
                />
                <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                      STATUS_PILL[schedule.status]
                    )}
                  >
                    {scheduleStatusLabel(schedule.status)}
                  </span>
                  <span>
                    {formatScheduleSpec(
                      schedule.scheduleSpec,
                      schedule.timezone
                    )}
                  </span>
                  <span>·</span>
                  <span>{scheduleSourceLabel(schedule.source)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => void handleRunNow()}
                  disabled={!canRunNow || runNow.isPending}
                >
                  {runNow.isPending ? (
                    <SpinnerGapIcon size={14} className="mr-1.5 animate-spin" />
                  ) : (
                    <HugeiconsIcon icon={PlayIcon} size={14} className="mr-1.5" />
                  )}
                  Run now
                </Button>
                {(schedule.status === "active" ||
                  schedule.status === "paused") && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handlePauseResume()}
                    disabled={update.isPending}
                  >
                    <HugeiconsIcon
                      icon={
                        schedule.status === "paused" ? PlayIcon : PauseIcon
                      }
                      size={14}
                      className="mr-1.5"
                    />
                    {schedule.status === "paused" ? "Resume" : "Pause"}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setDeleteOpen(true)}
                  className="text-destructive hover:text-destructive"
                >
                  <HugeiconsIcon icon={Delete02Icon} size={14} />
                </Button>
              </div>
            </div>

            {actionError && (
              <InlineNotice tone="error">{actionError}</InlineNotice>
            )}
            {actionInfo && (
              <InlineNotice tone="success">{actionInfo}</InlineNotice>
            )}
          </div>

          <section className="space-y-3">
            <h2 className="text-sm font-medium text-foreground">Instructions</h2>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onBlur={handlePromptBlur}
              className="min-h-[140px] font-mono text-sm"
            />
          </section>

          <section className="space-y-4">
            <h2 className="text-sm font-medium text-foreground">Properties</h2>
            <div className="space-y-4">
              <PropertyRow label="Next run">
                {schedule.status === "paused"
                  ? "Paused"
                  : formatAbsoluteTime(schedule.nextRunAt, schedule.timezone)}
                {schedule.nextRunAt && schedule.status === "active" && (
                  <span className="text-muted-foreground">
                    {" "}
                    ({formatRelativeTime(schedule.nextRunAt)})
                  </span>
                )}
              </PropertyRow>
              <PropertyRow label="Last run">
                {formatAbsoluteTime(schedule.lastRunAt, schedule.timezone)}
              </PropertyRow>
              <PropertyRow label="Timezone">{schedule.timezone}</PropertyRow>
              <PropertyRow label="Trust mode">
                <Select
                  value={trustMode}
                  onValueChange={(v) => {
                    const next = v as ScheduleTrustMode;
                    setTrustMode(next);
                    void saveField({ trustMode: next });
                  }}
                >
                  <SelectTrigger className="h-8 w-[180px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto_execute">Auto execute</SelectItem>
                    <SelectItem value="confirm_preview">
                      Confirm preview
                    </SelectItem>
                    <SelectItem value="ask_first">Ask first</SelectItem>
                  </SelectContent>
                </Select>
              </PropertyRow>
              <PropertyRow label="Inbox">
                <div className="flex items-center gap-2">
                  <Switch
                    checked={deliverInbox}
                    onCheckedChange={(checked) => {
                      setDeliverInbox(checked);
                      void saveField({ delivery: { inbox: checked } });
                    }}
                  />
                  <span className="text-sm text-muted-foreground">
                    {deliverInbox ? "On" : "Off"}
                  </span>
                </div>
              </PropertyRow>
              {meetingId && (
                <PropertyRow label="Source meeting">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 text-sm text-amber-500 hover:underline"
                    onClick={() => onOpenMeeting?.(meetingId)}
                  >
                    <HugeiconsIcon icon={Video02Icon} size={14} />
                    Open meeting
                  </button>
                </PropertyRow>
              )}
              <PropertyRow label="Created">
                {formatAbsoluteTime(schedule.createdAt, schedule.timezone)}
              </PropertyRow>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-medium text-foreground">Run history</h2>
            <ScheduleRunHistory
              runs={runs}
              timezone={schedule.timezone}
              highlightRunId={highlightRunId}
              isLoading={runsLoading}
            />
          </section>
        </div>
      </div>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete automation?</DialogTitle>
            <DialogDescription>
              This permanently deletes “{schedule.name}” and its run history.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleDelete()}
              disabled={remove.isPending}
            >
              {remove.isPending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PropertyRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[110px_minmax(0,1fr)] items-center gap-x-4 gap-y-2">
      <span className="text-sm text-muted-foreground">{label}</span>
      <div className="min-w-0 text-sm text-foreground">{children}</div>
    </div>
  );
}
