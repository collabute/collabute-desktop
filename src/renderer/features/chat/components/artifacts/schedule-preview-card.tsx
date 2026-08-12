import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  CalendarClockIcon,
  Cancel01Icon,
  CheckmarkCircle01Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { SchedulePreviewArtifactData } from "@renderer/features/chat/components/types";
import { cn } from "@renderer/lib/utils";
import { TaskExecutionProgress } from "./task-execution-progress";
import { useConfirmationHotkeys } from "./use-confirmation-hotkeys";
import { Card, CardContent } from "@renderer/components/ui/card";
import { Button } from "@renderer/components/ui/button";
import { Input } from "@renderer/components/ui/input";
import { Textarea } from "@renderer/components/ui/textarea";
import { formatScheduleSpec } from "@renderer/features/schedules/lib/schedule-spec-format";
import { useQueryClient } from "@tanstack/react-query";
import { scheduleKeys } from "@renderer/hooks/query-keys";

interface SchedulePreviewCardProps {
  data: SchedulePreviewArtifactData;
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

export function SchedulePreviewCard({
  data,
  autoSubmitNonce = 0,
  autoCancelNonce = 0,
  onStateChange,
  onConfirm,
  onViewSchedule,
}: SchedulePreviewCardProps) {
  const queryClient = useQueryClient();
  const schedule = data.schedule;
  const [localError, setLocalError] = useState<string | null>(null);
  const [editName, setEditName] = useState(schedule?.name ?? "");
  const [editPrompt, setEditPrompt] = useState(schedule?.prompt ?? "");
  const state = data.confirmationState ?? "pending";
  const result = data.confirmationResult ?? null;
  const error =
    (typeof data.confirmationError === "string"
      ? data.confirmationError
      : null) ?? localError;

  const handleConfirm = async () => {
    if (!data.pendingId) return;
    setLocalError(null);
    try {
      const modifications: Record<string, unknown> = {};
      if (editName.trim() && editName.trim() !== schedule?.name) {
        modifications.name = editName.trim();
      }
      if (editPrompt.trim() && editPrompt.trim() !== schedule?.prompt) {
        modifications.prompt = editPrompt.trim();
      }

      const res = await onConfirm(
        data.pendingId,
        true,
        Object.keys(modifications).length > 0 ? modifications : undefined
      );
      if (!res.success) {
        setLocalError(res.error ?? "Failed to create automation");
      } else {
        void queryClient.invalidateQueries({ queryKey: scheduleKeys.all });
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const handleCancel = async () => {
    if (!data.pendingId) return;
    try {
      await onConfirm(data.pendingId, false);
    } catch {
      setLocalError("Failed to cancel");
    }
  };

  const handleConfirmRef = useRef(handleConfirm);
  const handleCancelRef = useRef(handleCancel);
  handleConfirmRef.current = handleConfirm;
  handleCancelRef.current = handleCancel;

  useEffect(() => {
    onStateChange?.(state);
  }, [onStateChange, state]);

  useEffect(() => {
    if (!autoSubmitNonce || state !== "pending") return;
    void handleConfirmRef.current();
  }, [autoSubmitNonce, state]);

  useEffect(() => {
    if (!autoCancelNonce || state !== "pending") return;
    void handleCancelRef.current();
  }, [autoCancelNonce, state]);

  useConfirmationHotkeys(
    state === "pending",
    () => {
      if (!editName.trim() || !editPrompt.trim()) return;
      handleConfirmRef.current();
    },
    () => handleCancelRef.current()
  );

  if (data.error) {
    return (
      <Card className="border-destructive/30 py-0">
        <CardContent className="p-4 text-sm text-destructive">
          {data.error}
        </CardContent>
      </Card>
    );
  }

  if (state === "executing") {
    return <TaskExecutionProgress message="Creating automation…" />;
  }

  if (state === "done" && result) {
    const created = result.schedule as
      | { id?: string; name?: string }
      | null
      | undefined;
    const scheduleId =
      created && typeof created === "object" && typeof created.id === "string"
        ? created.id
        : null;
    const name =
      (created && typeof created.name === "string" && created.name) ||
      editName ||
      "Automation";

    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="border-border py-0 overflow-hidden">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-500/15">
                <HugeiconsIcon
                  icon={CheckmarkCircle01Icon}
                  size={18}
                  className="text-emerald-500"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-foreground">
                  Automation created
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  {name}
                </div>
              </div>
            </div>
            {scheduleId && onViewSchedule && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onViewSchedule(scheduleId)}
              >
                View automation
              </Button>
            )}
            {typeof result.error === "string" && result.error ? (
              <p className="text-xs text-destructive">{result.error}</p>
            ) : null}
          </CardContent>
        </Card>
      </motion.div>
    );
  }

  if (state === "cancelled") {
    return (
      <Card className="border-border py-0">
        <CardContent className="p-4 text-sm text-muted-foreground">
          Automation creation cancelled.
        </CardContent>
      </Card>
    );
  }

  if (state === "failed" || error) {
    return (
      <Card className="border-destructive/30 py-0">
        <CardContent className="p-4 text-sm text-destructive">
          {error ?? "Failed to create automation"}
        </CardContent>
      </Card>
    );
  }

  const cadence =
    schedule?.scheduleSpec &&
    formatScheduleSpec(schedule.scheduleSpec, schedule.timezone ?? "UTC");

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="border-border py-0 overflow-hidden">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <HugeiconsIcon
              icon={CalendarClockIcon}
              size={16}
              className="text-muted-foreground"
            />
            <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              Automation preview
            </span>
            {cadence && (
              <span className="text-xs text-muted-foreground truncate">
                {cadence}
              </span>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Name
            </label>
            <Input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="Automation name"
              className="h-7"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Instructions
            </label>
            <Textarea
              value={editPrompt}
              onChange={(e) => setEditPrompt(e.target.value)}
              className={cn("min-h-[88px] font-mono text-xs")}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void handleCancel()}
            >
              <HugeiconsIcon icon={Cancel01Icon} size={14} className="mr-1" />
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={() => void handleConfirm()}
              disabled={!editName.trim() || !editPrompt.trim()}
            >
              <HugeiconsIcon
                icon={CheckmarkCircle01Icon}
                size={14}
                className="mr-1"
              />
              Create automation
            </Button>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
