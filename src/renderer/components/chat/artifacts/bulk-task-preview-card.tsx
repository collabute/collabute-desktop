import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { CheckIcon, XIcon } from "@phosphor-icons/react";
import type { BulkTaskPreviewArtifactData } from "../types";
import type { LinearTeamMember } from "../../../../shared/types";
import { TaskExecutionProgress } from "./task-execution-progress";
import { TaskSuccessCard } from "./task-success-card";
import { TaskErrorCard } from "./task-error-card";
import { TaskCancelledCard } from "./task-cancelled-card";
import { Card, CardContent } from "../../ui/card";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";
import { DatePicker } from "../../ui/date-picker";

interface BulkTaskPreviewCardProps {
  data: BulkTaskPreviewArtifactData;
  teamMembers?: LinearTeamMember[];
  autoSubmitNonce?: number;
  autoCancelNonce?: number;
  onStateChange?: (state: "pending" | "executing" | "done" | "cancelled") => void;
  onConfirm: (
    pendingId: string,
    confirmed: boolean,
    modifications?: Record<string, unknown>
  ) => Promise<{
    success: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }>;
  onConnectIntegration?: (integrationType: string) => void;
  onRetryFailed?: (failedTitles: string[]) => void;
}

export function BulkTaskPreviewCard({
  data,
  autoSubmitNonce = 0,
  autoCancelNonce = 0,
  onStateChange,
  onConfirm,
  onConnectIntegration,
  onRetryFailed,
}: BulkTaskPreviewCardProps) {
  const [state, setState] = useState<
    "pending" | "executing" | "done" | "cancelled"
  >("pending");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  const [edits, setEdits] = useState<
    Record<number, { title?: string; dueDate?: string }>
  >({});

  const handleConfirm = async () => {
    setState("executing");
    setError(null);
    try {
      let modifications: Record<string, unknown> | undefined;
      const hasChanges = Object.keys(edits).length > 0;
      if (hasChanges) {
        modifications = {
          tasks: data.tasks.map((t, i) => {
            const e = edits[i];
            return {
              title: e?.title ?? t.title,
              dueDate: e?.dueDate ? `${e.dueDate}T12:00:00.000Z` : t.dueDate,
            };
          }),
        };
      }

      try {
        const linearStatus = await window.collabute.linear.getStatus();
        if (!linearStatus.connected) {
          setError("Linear is not connected. Reconnect Linear in Settings > Integrations.");
          setState("pending");
          return;
        }
        if (!linearStatus.teamId) {
          setError(
            "No default Linear team is selected. Choose a default team in Settings > Integrations, then try again."
          );
          setState("pending");
          return;
        }
      } catch (statusError) {
        console.warn("[BulkTaskPreviewCard] Failed to verify Linear status:", statusError);
      }

      const res = await onConfirm(data.pendingId, true, modifications);
      if (res.success && res.result) {
        const r = res.result as Record<string, unknown>;
        if (r.type === "task_cancelled") {
          setState("cancelled");
        } else if (r.type === "task_executed" && r.error) {
          setError((r.error as string) ?? "Failed");
          setState("pending");
        } else {
          setResult(r);
          setState("done");
        }
      } else {
        setError(res.error ?? "Failed to create tasks");
        setState("pending");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      setState("pending");
    }
  };

  const handleCancel = async () => {
    setState("executing");
    try {
      await onConfirm(data.pendingId, false);
      setState("cancelled");
    } catch {
      setState("pending");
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

  useEffect(() => {
    if (state !== "pending") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !(e.target as HTMLElement).closest("textarea")) {
        e.preventDefault();
        handleConfirmRef.current();
      } else if (e.key === "Escape") {
        e.preventDefault();
        handleCancelRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state]);

  if (data.error) {
    return <TaskErrorCard kind="generic" message={data.error} />;
  }

  if (data.notConnected) {
    return (
      <TaskErrorCard
        kind="not_connected"
        onConnectLinear={
          onConnectIntegration
            ? () => onConnectIntegration("linear")
            : undefined
        }
      />
    );
  }

  if (state === "executing") {
    return <TaskExecutionProgress message="Creating tasks in Linear..." />;
  }

  if (state === "done" && result) {
    const tasks = result.tasks as Array<{
      success: boolean;
      task?: { key?: string; title?: string; url?: string };
      title?: string;
      error?: string;
    }>;
    return (
      <TaskSuccessCard
        action="create"
        tasks={tasks}
        created={result.created as number}
        failed={result.failed as number}
        onRetryFailed={onRetryFailed}
      />
    );
  }

  if (state === "cancelled") {
    return <TaskCancelledCard />;
  }

  const updateEdit = (i: number, field: "title" | "dueDate", value: string) => {
    setEdits((prev) => ({
      ...prev,
      [i]: { ...prev[i], [field]: value },
    }));
  };

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="border-border py-0 overflow-hidden">
        <CardContent className="p-4 space-y-3">
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {data.tasks.map((t, i) => (
              <div key={i} className="flex gap-2 items-center">
                <Input
                  value={edits[i]?.title ?? t.title}
                  onChange={(e) => updateEdit(i, "title", e.target.value)}
                  placeholder="Task title"
                  className="h-7 flex-1"
                />
                <DatePicker
                  value={edits[i]?.dueDate ?? t.dueDate?.slice(0, 10) ?? ""}
                  onChange={(v) => updateEdit(i, "dueDate", v)}
                  placeholder="mm/dd/yyyy"
                  className="h-7 w-32"
                />
              </div>
            ))}
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex gap-2 pt-1">
            <Button
              variant="default"
              size="sm"
              onClick={handleConfirm}
              className="flex-1"
            >
              <CheckIcon />
              Create all
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCancel}
              className="flex-1"
            >
              <XIcon />
              Cancel
            </Button>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
