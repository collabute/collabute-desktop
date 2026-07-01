import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon, CheckListIcon } from "@hugeicons/core-free-icons";
import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import type { CalendarEventPreviewArtifactData } from "@renderer/features/chat/components/types";
import { cn } from "@renderer/lib/utils";
import { TaskExecutionProgress } from "./task-execution-progress";
import { CalendarEventSuccessCard } from "./calendar-event-success-card";
import { CalendarEventErrorCard } from "./calendar-event-error-card";
import { CalendarEventCancelledCard } from "./calendar-event-cancelled-card";
import { ConnectPromptCard } from "./connect-prompt-card";
import { Card, CardContent } from "@renderer/components/ui/card";
import { Button } from "@renderer/components/ui/button";
import { Input } from "@renderer/components/ui/input";

function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const h = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${day}T${h}:${min}`;
}

function fromDatetimeLocalToISO(value: string): string {
  if (!value) return "";
  const d = new Date(value);
  return isNaN(d.getTime()) ? "" : d.toISOString();
}

interface CalendarEventPreviewCardProps {
  data: CalendarEventPreviewArtifactData;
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
  onConnectIntegration?: (integrationType: string) => Promise<void> | void;
}

export function CalendarEventPreviewCard({
  data,
  autoSubmitNonce = 0,
  autoCancelNonce = 0,
  onStateChange,
  onConfirm,
  onConnectIntegration,
}: CalendarEventPreviewCardProps) {
  const [localError, setLocalError] = useState<string | null>(null);

  const event = data.event;
  const [editTitle, setEditTitle] = useState(event?.title ?? "");
  const [editStartTime, setEditStartTime] = useState(
    event?.startTime ? toDatetimeLocalValue(event.startTime) : ""
  );
  const [editEndTime, setEditEndTime] = useState(
    event?.endTime ? toDatetimeLocalValue(event.endTime) : ""
  );
  const [editDescription, setEditDescription] = useState(
    event?.description ?? ""
  );
  const [editLocation, setEditLocation] = useState(event?.location ?? "");
  const [editAttendees, setEditAttendees] = useState(
    event?.attendees?.join(", ") ?? ""
  );
  const state = data.confirmationState ?? "pending";
  const result = data.confirmationResult ?? null;
  const providerLabel =
    data.provider === "google" ? "Google Calendar" : "Outlook Calendar";
  const error =
    (typeof data.confirmationError === "string"
      ? data.confirmationError
      : null) ?? localError;

  const handleConfirm = async () => {
    if (!data.pendingId) return;
    setLocalError(null);
    try {
      const startISO = fromDatetimeLocalToISO(editStartTime);
      const endISO = fromDatetimeLocalToISO(editEndTime);
      const attendeesList = editAttendees
        .split(/[,;]/)
        .map((e) => e.trim())
        .filter(Boolean);

      let modifications: Record<string, unknown> | undefined;
      const hasEdits =
        editTitle !== event?.title ||
        startISO !== event?.startTime ||
        endISO !== event?.endTime ||
        editDescription !== event?.description ||
        editLocation !== event?.location ||
        attendeesList.join(", ") !== (event?.attendees?.join(", ") ?? "");

      if (hasEdits || data.action === "update") {
        modifications = {
          title: editTitle,
          startTime: startISO,
          endTime: endISO,
          description: editDescription || undefined,
          location: editLocation || undefined,
          attendees: attendeesList.length > 0 ? attendeesList : undefined,
        };
      }

      const res = await onConfirm(data.pendingId, true, modifications);
      if (!res.success) {
        setLocalError(res.error ?? "Failed to create event");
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
      setLocalError("Failed to cancel calendar action");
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
        if (!editTitle.trim()) return;
        handleConfirmRef.current();
      } else if (e.key === "Escape") {
        e.preventDefault();
        handleCancelRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state, editTitle]);

  if (data.error) {
    return <CalendarEventErrorCard message={data.error} />;
  }

  if (data.notConnected) {
    return (
      <ConnectPromptCard
        integrationType="outlook_calendar"
        integrationName="Outlook Calendar"
        message={
          (data as unknown as { message?: string }).message ??
          "You don't have Outlook Calendar connected yet."
        }
        onConnect={
          onConnectIntegration
            ? () => onConnectIntegration("outlook_calendar")
            : undefined
        }
      />
    );
  }

  if (state === "executing") {
    const isUpdate = data.action === "update";
    return (
      <TaskExecutionProgress
        message={
          isUpdate ? "Updating calendar event..." : "Creating calendar event..."
        }
      />
    );
  }

  if (state === "done" && result) {
    const ev = result.event as {
      id?: string;
      htmlLink?: string;
      webLink?: string;
      summary?: string;
      subject?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    };
    const action = (result as Record<string, unknown>).action as
      | "create"
      | "update"
      | undefined;
    return <CalendarEventSuccessCard event={ev} action={action} provider={data.provider} />;
  }

  if (state === "cancelled") {
    return <CalendarEventCancelledCard />;
  }

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="border-border py-0 overflow-hidden">
        <CardContent className="p-4 space-y-3">
          <div className="space-y-2">
            <div className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              {providerLabel}
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Title
              </label>
              <Input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Event title"
                className="h-7"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">
                  Start
                </label>
                <Input
                  type="datetime-local"
                  value={editStartTime}
                  onChange={(e) => setEditStartTime(e.target.value)}
                  className={cn(
                    "h-7 text-xs",
                    !editStartTime && "text-muted-foreground"
                  )}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">
                  End
                </label>
                <Input
                  type="datetime-local"
                  value={editEndTime}
                  onChange={(e) => setEditEndTime(e.target.value)}
                  className={cn(
                    "h-7 text-xs",
                    !editEndTime && "text-muted-foreground"
                  )}
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Attendees (comma-separated emails)
              </label>
              <Input
                value={editAttendees}
                onChange={(e) => setEditAttendees(e.target.value)}
                placeholder="email@example.com, other@example.com"
                className="h-7"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Location (optional)
              </label>
              <Input
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
                placeholder="Meeting room or address"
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
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex gap-2 pt-1">
            <Button
              variant="default"
              size="sm"
              onClick={handleConfirm}
              disabled={
                state !== "pending" ||
                !editTitle.trim() ||
                !editStartTime ||
                !editEndTime
              }
              className="flex-1"
            >
              <HugeiconsIcon icon={CheckListIcon} />
              Confirm
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCancel}
              disabled={state !== "pending"}
              className="flex-1"
            >
              <HugeiconsIcon icon={Cancel01Icon} />
              Cancel
            </Button>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
