import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type {
  SchedulePreviewArtifactData,
} from "@renderer/features/chat/components/types";
import type { ScheduleSpec, ScheduleTrustMode } from "@shared/types";
import {
  formatScheduleDelivery,
  formatScheduleSpec,
  formatTrustMode,
  humanizeCron,
} from "@renderer/features/schedules/lib/schedule-display";
import { scheduleKeys } from "@renderer/features/schedules/hooks/use-schedule-queries";
import { cn } from "@renderer/lib/utils";
import { useConfirmationHotkeys } from "./use-confirmation-hotkeys";
import { TaskExecutionProgress } from "./task-execution-progress";
import { ScheduleSuccessCard } from "./schedule-success-card";
import { ScheduleErrorCard } from "./schedule-error-card";
import { ScheduleCancelledCard } from "./schedule-cancelled-card";
import { Card, CardContent } from "@renderer/components/ui/card";
import { Input } from "@renderer/components/ui/input";
import { Textarea } from "@renderer/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { ADVANCED_FEATURE_EVENTS } from "@renderer/lib/analytics/events";

interface SchedulePreviewCardProps {
  data: SchedulePreviewArtifactData;
  embeddedInTray?: boolean;
  autoSubmitNonce?: number;
  autoCancelNonce?: number;
  onStateChange?: (
    state: "pending" | "executing" | "done" | "cancelled" | "failed"
  ) => void;
  onConfirm: (
    pendingId: string,
    confirmed: boolean,
    modifications?: Record<string, unknown>
  ) => Promise<{
    success: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }>;
  onViewSchedule?: (scheduleId: string) => void;
}

const TRUST_OPTIONS: ScheduleTrustMode[] = [
  "confirm_preview",
  "ask_first",
  "auto_execute",
];

const CADENCE_PRESETS = [
  { id: "weekdays-8", spec: { type: "cron", expression: "0 8 * * 1-5" } as const },
  { id: "monday-9", spec: { type: "cron", expression: "0 9 * * 1" } as const },
  { id: "friday-16", spec: { type: "cron", expression: "0 16 * * 5" } as const },
  { id: "weekdays-18", spec: { type: "cron", expression: "0 18 * * 1-5" } as const },
  { id: "tue-thu-10", spec: { type: "cron", expression: "0 10 * * 2,4" } as const },
] as const;

function toDatetimeLocalValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

function fromDatetimeLocalToISO(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

function cadencePresetId(spec: ScheduleSpec | undefined): string {
  if (!spec || spec.type !== "cron") return "custom";
  return CADENCE_PRESETS.find((preset) => preset.spec.expression === spec.expression)?.id
    ?? "custom";
}

export function SchedulePreviewCard({
  data,
  embeddedInTray = false,
  autoSubmitNonce = 0,
  autoCancelNonce = 0,
  onStateChange,
  onConfirm,
  onViewSchedule,
}: SchedulePreviewCardProps) {
  const queryClient = useQueryClient();
  const [localError, setLocalError] = useState<string | null>(null);
  const schedule = data.schedule;
  const state = data.confirmationState ?? "pending";
  const error =
    (typeof data.confirmationError === "string" ? data.confirmationError : null) ??
    localError;

  const [editName, setEditName] = useState(schedule?.name ?? "");
  const [editPrompt, setEditPrompt] = useState(schedule?.prompt ?? "");
  const [editTrust, setEditTrust] = useState<ScheduleTrustMode>(
    schedule?.trustMode ?? "confirm_preview"
  );
  const [editCadenceId, setEditCadenceId] = useState(
    cadencePresetId(schedule?.scheduleSpec)
  );
  const [editRunAt, setEditRunAt] = useState(
    schedule?.scheduleSpec?.type === "once"
      ? toDatetimeLocalValue(schedule.scheduleSpec.runAt)
      : ""
  );

  const handleConfirm = async (confirmed: boolean) => {
    if (!data.pendingId) return;
    setLocalError(null);
    onStateChange?.(confirmed ? "executing" : "cancelled");
    try {
      let modifications: Record<string, unknown> | undefined;
      if (confirmed) {
        const nextSpec = resolveEditedSpec(
          schedule?.scheduleSpec,
          editCadenceId,
          editRunAt
        );
        const originalSpec = JSON.stringify(schedule?.scheduleSpec ?? null);
        const nextSpecJson = JSON.stringify(nextSpec ?? null);
        const hasEdits =
          editName !== (schedule?.name ?? "") ||
          editPrompt !== (schedule?.prompt ?? "") ||
          editTrust !== (schedule?.trustMode ?? "confirm_preview") ||
          nextSpecJson !== originalSpec;

        if (hasEdits) {
          modifications = {
            name: editName.trim() || schedule?.name,
            prompt: editPrompt,
            trustMode: editTrust,
            scheduleSpec: nextSpec,
          };
        }
      }

      const res = await onConfirm(data.pendingId, confirmed, modifications);
      if (!confirmed) {
        onStateChange?.("cancelled");
        return;
      }
      if (!res.success) {
        setLocalError(res.error ?? "Failed to start routine");
        onStateChange?.("failed");
        trackEvent(ADVANCED_FEATURE_EVENTS.AUTOMATION_FAILED, {
          source: "chat_preview",
          error: res.error ?? "unknown",
        });
        return;
      }
      void queryClient.invalidateQueries({ queryKey: scheduleKeys.all });
      onStateChange?.("done");
      trackEvent(ADVANCED_FEATURE_EVENTS.AUTOMATION_CREATED, {
        source: "chat_preview",
        kind: schedule?.kind,
        trustMode: editTrust,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Failed to start routine");
      onStateChange?.("failed");
    }
  };

  const handleConfirmRef = useRef(handleConfirm);
  handleConfirmRef.current = handleConfirm;

  useEffect(() => {
    onStateChange?.(state);
  }, [onStateChange, state]);

  useEffect(() => {
    if (!autoSubmitNonce || state !== "pending") return;
    void handleConfirmRef.current(true);
  }, [autoSubmitNonce, state]);

  useEffect(() => {
    if (!autoCancelNonce || state !== "pending") return;
    void handleConfirmRef.current(false);
  }, [autoCancelNonce, state]);

  useConfirmationHotkeys(
    !embeddedInTray && state === "pending" && Boolean(data.pendingId),
    () => void handleConfirm(true),
    () => void handleConfirm(false)
  );

  if (data.error) {
    return <ScheduleErrorCard message={data.error} />;
  }

  if (state === "executing") {
    return <TaskExecutionProgress message="Starting routine…" />;
  }

  if (state === "done") {
    const createdScheduleId =
      typeof data.confirmationResult?.scheduleId === "string"
        ? data.confirmationResult.scheduleId
        : null;
    return (
      <ScheduleSuccessCard
        name={editName || schedule?.name}
        onView={
          createdScheduleId && onViewSchedule
            ? () => onViewSchedule(createdScheduleId)
            : undefined
        }
      />
    );
  }

  if (state === "cancelled") {
    return <ScheduleCancelledCard />;
  }

  if (state === "failed") {
    return <ScheduleErrorCard message={error ?? undefined} />;
  }

  const isOnce = schedule?.kind === "ONE_SHOT" || schedule?.scheduleSpec?.type === "once";

  return (
    <Card
      className={cn(
        embeddedInTray ? "border-0 bg-transparent shadow-none" : "border-border/80 bg-card/80",
        error && "border-destructive/40"
      )}
    >
      <CardContent className={cn("space-y-3", embeddedInTray ? "p-0" : "p-4")}>
        {!embeddedInTray ? (
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {schedule?.kind === "RECURRING" ? "Recurring routine" : "One-shot routine"}
          </p>
        ) : null}

        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Name
          </label>
          <Input
            value={editName}
            onChange={(event) => setEditName(event.target.value)}
            placeholder="Routine name"
            className="h-7"
          />
        </div>

        {isOnce ? (
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              When
            </label>
            <Input
              type="datetime-local"
              value={editRunAt}
              onChange={(event) => setEditRunAt(event.target.value)}
              className="h-7 text-xs"
            />
          </div>
        ) : (
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Cadence
            </label>
            <Select
              value={editCadenceId}
              onValueChange={(value) => {
                if (typeof value === "string") setEditCadenceId(value);
              }}
            >
              <SelectTrigger className="h-7 text-xs">
                <SelectValue>
                  {editCadenceId === "custom"
                    ? formatScheduleSpec(schedule?.scheduleSpec, schedule?.timezone)
                    : humanizeCron(
                        CADENCE_PRESETS.find((preset) => preset.id === editCadenceId)
                          ?.spec.expression ?? ""
                      )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {CADENCE_PRESETS.map((preset) => (
                  <SelectItem key={preset.id} value={preset.id}>
                    {humanizeCron(preset.spec.expression)}
                  </SelectItem>
                ))}
                <SelectItem value="custom">
                  {formatScheduleSpec(schedule?.scheduleSpec, schedule?.timezone)}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Prompt
          </label>
          <Textarea
            value={editPrompt}
            onChange={(event) => setEditPrompt(event.target.value)}
            className="min-h-24 text-xs"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Trust
          </label>
          <Select
            value={editTrust}
            onValueChange={(value) => {
              if (
                value === "ask_first" ||
                value === "confirm_preview" ||
                value === "auto_execute"
              ) {
                setEditTrust(value);
              }
            }}
          >
            <SelectTrigger className="h-7 text-xs">
              <SelectValue>{formatTrustMode(editTrust)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {TRUST_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  {formatTrustMode(option)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <p className="text-xs text-muted-foreground">
          Delivery: {formatScheduleDelivery(schedule?.delivery)}
        </p>
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
      </CardContent>
    </Card>
  );
}

function resolveEditedSpec(
  original: ScheduleSpec | undefined,
  cadenceId: string,
  runAtLocal: string
): ScheduleSpec | undefined {
  if (original?.type === "once" || runAtLocal) {
    const iso = fromDatetimeLocalToISO(runAtLocal);
    if (iso) return { type: "once", runAt: iso };
    return original;
  }
  const preset = CADENCE_PRESETS.find((item) => item.id === cadenceId);
  if (preset) return preset.spec;
  return original;
}
