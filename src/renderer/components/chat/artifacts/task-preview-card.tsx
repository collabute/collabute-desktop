import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { CheckIcon, XIcon } from "@phosphor-icons/react";
import type { TaskPreviewArtifactData } from "../types";
import type { LinearTeamMember } from "../../../../shared/types";
import { cn } from "../../../lib/utils";
import { parseTaskError } from "../../../lib/task-error-parse";
import { TaskExecutionProgress } from "./task-execution-progress";
import { TaskSuccessCard } from "./task-success-card";
import { TaskErrorCard } from "./task-error-card";
import { TaskCancelledCard } from "./task-cancelled-card";
import { Card, CardContent } from "../../ui/card";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";
import { DatePicker } from "../../ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui/select";

const PRIORITY_OPTIONS = ["NONE", "LOW", "MEDIUM", "HIGH", "URGENT"] as const;

function formatDiffValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "string") {
    try {
      const d = new Date(v);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
      }
    } catch {
      /* ignore */
    }
    return v;
  }
  return String(v);
}

interface TaskPreviewCardProps {
  data: TaskPreviewArtifactData;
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
}

export function TaskPreviewCard({
  data,
  teamMembers = [],
  autoSubmitNonce = 0,
  autoCancelNonce = 0,
  onStateChange,
  onConfirm,
  onConnectIntegration,
}: TaskPreviewCardProps) {
  const [state, setState] = useState<
    "pending" | "executing" | "done" | "cancelled"
  >("pending");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  const [editTitle, setEditTitle] = useState(data.task?.title ?? "");
  const [editDescription, setEditDescription] = useState(
    data.task?.description ?? ""
  );
  const [editPriority, setEditPriority] = useState(
    data.task?.priority ?? "MEDIUM"
  );
  const [editAssigneeEmail, setEditAssigneeEmail] = useState(
    data.task?.assigneeEmail ?? data.proposedAssignee?.email ?? ""
  );
  const [editAssigneeExternalId, setEditAssigneeExternalId] = useState<
    string | null
  >(null);
  const [editDueDate, setEditDueDate] = useState(
    data.task?.dueDate?.slice(0, 10) ?? ""
  );

  const handleConfirm = async () => {
    setState("executing");
    setError(null);
    try {
      let modifications: Record<string, unknown> | undefined;
      if (data.action === "create") {
        modifications = {};
        if (editTitle !== data.task?.title) modifications.title = editTitle;
        if (editDescription !== data.task?.description)
          modifications.description = editDescription;
        if (editPriority !== data.task?.priority)
          modifications.priority = editPriority;
        if (editAssigneeExternalId) {
          modifications.assigneeExternalId = editAssigneeExternalId;
        } else if (
          editAssigneeEmail !==
          (data.task?.assigneeEmail ?? data.proposedAssignee?.email)
        ) {
          modifications.assigneeEmail = editAssigneeEmail || undefined;
        }
        if (editDueDate !== data.task?.dueDate?.slice(0, 10))
          modifications.dueDate = editDueDate
            ? `${editDueDate}T12:00:00.000Z`
            : undefined;
        if (Object.keys(modifications).length === 0) modifications = undefined;
      }

      if (data.action === "create") {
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
          console.warn("[TaskPreviewCard] Failed to verify Linear status:", statusError);
        }
      }

      const res = await onConfirm(data.pendingId, true, modifications);
      if (res.success && res.result) {
        const r = res.result as Record<string, unknown>;
        if (r.type === "task_cancelled") {
          setState("cancelled");
        } else if (r.type === "task_executed" && r.error) {
          let nextError = (r.error as string) ?? "Failed";
          if (
            data.action === "create" &&
            nextError.toLowerCase() === "failed to create task"
          ) {
            try {
              const linearStatus = await window.collabute.linear.getStatus();
              if (!linearStatus.connected) {
                nextError =
                  "Linear is not connected. Reconnect Linear in Settings > Integrations.";
              } else if (!linearStatus.teamId) {
                nextError =
                  "No default Linear team is selected. Choose a default team in Settings > Integrations, then try again.";
              }
            } catch (statusError) {
              console.warn(
                "[TaskPreviewCard] Failed to enrich create-task error with Linear status:",
                statusError
              );
            }
          }
          setError(nextError);
          setState("pending");
        } else {
          setResult(r);
          setState("done");
        }
      } else {
        setError(res.error ?? "Failed to create task");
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
        if (data.action === "create" && !editTitle.trim()) return;
        handleConfirmRef.current();
      } else if (e.key === "Escape") {
        e.preventDefault();
        handleCancelRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state, data.action, editTitle]);

  if (data.error) {
    const parsed = parseTaskError(data.error);
    return (
      <TaskErrorCard
        kind={parsed.kind}
        message={parsed.message}
        taskIdentifier={parsed.taskIdentifier}
        userEmail={parsed.userEmail}
      />
    );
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
    const msg =
      data.action === "create"
        ? "Creating task in Linear..."
        : data.action === "update"
          ? "Updating task..."
          : "Assigning task...";
    return <TaskExecutionProgress message={msg} />;
  }

  if (state === "done" && result) {
    const task = result.task as
      | {
          key?: string;
          title?: string;
          url?: string;
          priority?: string;
          dueDate?: string;
          assignee?: string;
        }
      | undefined;
    return (
      <TaskSuccessCard
        action={data.action}
        task={
          task
            ? {
                key: task.key,
                title: task.title,
                url: task.url,
                priority: task.priority,
                dueDate: task.dueDate,
                assignee: task.assignee,
              }
            : undefined
        }
      />
    );
  }

  if (state === "cancelled") {
    return <TaskCancelledCard />;
  }

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="border-border py-0 overflow-hidden">
        <CardContent className="p-4 space-y-3">
          {data.action === "create" && (
            <div className="space-y-2">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">
                  Title
                </label>
                <Input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Task title"
                  className="h-7"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">
                  Description (optional)
                </label>
                <textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Add details..."
                  rows={2}
                  className={cn(
                    "w-full px-2.5 py-1.5 text-xs rounded-[var(--radius)] border border-border bg-transparent",
                    "focus:outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground resize-none"
                  )}
                />
              </div>
              <div className="flex gap-2">
                <div className="flex-1">
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">
                    Priority
                  </label>
                  <Select
                    value={editPriority}
                    onValueChange={(v) => setEditPriority(v)}
                  >
                    <SelectTrigger className="h-7 bg-transparent">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PRIORITY_OPTIONS.map((p) => (
                        <SelectItem key={p} value={p}>
                          {p}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex-1">
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">
                    Due date
                  </label>
                  <DatePicker
                    value={editDueDate || undefined}
                    onChange={setEditDueDate}
                    placeholder="mm/dd/yyyy"
                    className="h-7 bg-transparent"
                  />
                </div>
              </div>
              {teamMembers.length > 0 ? (
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">
                    Assignee
                  </label>
                  <Select
                    value={editAssigneeExternalId ?? "__unassigned__"}
                    onValueChange={(val) => {
                      if (val === "__unassigned__") {
                        setEditAssigneeExternalId(null);
                        setEditAssigneeEmail("");
                        return;
                      }
                      const m = teamMembers.find(
                        (x) => (x.externalId ?? x.id) === val
                      );
                      setEditAssigneeExternalId(val);
                      setEditAssigneeEmail(m?.email ?? "");
                    }}
                  >
                    <SelectTrigger className="h-7 bg-transparent">
                      <SelectValue placeholder="Unassigned" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__unassigned__">Unassigned</SelectItem>
                      {teamMembers.map((m) => (
                        <SelectItem key={m.id} value={m.externalId ?? m.id}>
                          {m.displayName ?? m.name}{" "}
                          {m.email ? `(${m.email})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">
                    Assignee email (optional)
                  </label>
                  <Input
                    type="email"
                    value={editAssigneeEmail}
                    onChange={(e) => setEditAssigneeEmail(e.target.value)}
                    placeholder="email@example.com"
                    className="h-7"
                  />
                </div>
              )}
            </div>
          )}

          {data.action === "update" &&
            data.currentValues !== undefined &&
            data.proposedChanges !== undefined && (
              <div className="text-sm space-y-2">
                {data.taskIdentifier && (
                  <p className="text-muted-foreground">
                    Task:{" "}
                    <span className="font-medium text-foreground">
                      {data.taskIdentifier}
                    </span>
                  </p>
                )}
                {(data.currentValues.title != null ||
                  data.proposedChanges.title != null) && (
                  <p className="text-foreground">
                    &quot;
                    {formatDiffValue(
                      data.proposedChanges.title ?? data.currentValues.title
                    )}
                    &quot;
                  </p>
                )}
                <div className="space-y-1">
                  <p className="text-label">Changes</p>
                  {Object.entries(data.proposedChanges).map(
                    ([key, toVal]): React.ReactNode => {
                      const fromVal = data.currentValues?.[key];
                      const fromStr = formatDiffValue(fromVal);
                      const toStr = formatDiffValue(toVal);
                      if (fromStr === toStr) return null;
                      const label =
                        key === "dueDate"
                          ? "Due date"
                          : key.charAt(0).toUpperCase() + key.slice(1);
                      return (
                        <p key={key} className="text-xs text-foreground">
                          {label}:{" "}
                          <span className="text-muted-foreground">
                            {fromStr}
                          </span>
                          {" → "}
                          <span className="font-medium">{toStr}</span>
                        </p>
                      );
                    }
                  )}
                </div>
              </div>
            )}

          {data.action === "assign" && (
            <div className="text-sm space-y-1">
              {data.taskIdentifier && (
                <p className="text-muted-foreground">
                  Task:{" "}
                  <span className="font-medium text-foreground">
                    {data.taskIdentifier}
                  </span>
                </p>
              )}
              {data.currentAssignee && (
                <p className="text-muted-foreground">
                  Current: {data.currentAssignee}
                </p>
              )}
              {data.proposedAssignee && (
                <p className="text-xs">
                  Assign to: {data.proposedAssignee.name} (
                  {data.proposedAssignee.email})
                </p>
              )}
            </div>
          )}

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex gap-2 pt-1">
            <Button
              variant="default"
              size="sm"
              onClick={handleConfirm}
              disabled={data.action === "create" && !editTitle.trim()}
              className="flex-1"
            >
              <CheckIcon />
              Confirm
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
