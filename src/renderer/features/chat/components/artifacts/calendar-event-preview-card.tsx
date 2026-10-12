import { getIntlLocale, t } from "@renderer/lib/i18n";
import { useState, useRef } from "react";
import type {
  CalendarEventPreviewArtifactData,
  ConnectPromptArtifactData,
} from "@renderer/features/chat/components/types";
import { connectPromptFromProvider } from "@renderer/features/chat/lib/connect-prompt-continue";
import { TaskExecutionProgress } from "./task-execution-progress";
import {
  CalendarEventSuccessCard,
  calendarHeader,
} from "./calendar-event-success-card";
import { CalendarEventErrorCard } from "./calendar-event-error-card";
import { CalendarEventCancelledCard } from "./calendar-event-cancelled-card";
import { ConnectPromptCard } from "./connect-prompt-card";
import { ApprovalCard } from "./approval-card";
import {
  ChatField,
  ChatFieldGrid,
  PropChip,
  PropList,
  chatInputClass,
  chatTextareaClass,
} from "@renderer/features/chat/components/chat-card";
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
  onConfirm: (
    pendingId: string,
    confirmed: boolean,
    modifications?: Record<string, unknown>
  ) => Promise<{
    success: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }>;
  onConnectIntegration?: (
    integrationType: string,
    data?: ConnectPromptArtifactData,
    options?: { projectId?: string }
  ) => Promise<void> | void;
  onSkipConnect?: (data: ConnectPromptArtifactData) => Promise<void> | void;
}

export function CalendarEventPreviewCard({
  data,
  onConfirm,
  onConnectIntegration,
  onSkipConnect,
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
        setLocalError(res.error ?? t("Failed to create event"));
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t("Unknown error"));
    }
  };

  const handleCancel = async () => {
    if (!data.pendingId) return;
    try {
      await onConfirm(data.pendingId, false);
    } catch {
      setLocalError(t("Failed to cancel calendar action"));
    }
  };

  const handleConfirmRef = useRef(handleConfirm);
  const handleCancelRef = useRef(handleCancel);
  handleConfirmRef.current = handleConfirm;
  handleCancelRef.current = handleCancel;

  const [editing, setEditing] = useState(false);

  if (data.error) {
    return (
      <CalendarEventErrorCard
        message={data.error}
        provider={data.provider}
        action={data.action === "update" ? "update" : "create"}
      />
    );
  }

  if (data.notConnected) {
    const integrationType =
      data.provider === "google" ? "google_calendar" : "outlook_calendar";
    const connectData = connectPromptFromProvider(
      integrationType,
      providerLabel,
      (data as unknown as { message?: string }).message ??
        `I can help with that, but ${providerLabel} isn't connected yet. Connect it and I'll continue.`
    );
    return (
      <ConnectPromptCard
        integrationType={integrationType}
        integrationName={providerLabel}
        toolName="prepareCreateCalendarEvent"
        hasPrecedingText={false}
        message={connectData.message}
        onConnect={
          onConnectIntegration
            ? (options) =>
                onConnectIntegration(integrationType, connectData, options)
            : undefined
        }
        onSkip={onSkipConnect ? () => onSkipConnect(connectData) : undefined}
      />
    );
  }

  if (state === "executing") {
    const isUpdate = data.action === "update";
    return (
      <TaskExecutionProgress
        header={calendarHeader(data.provider, isUpdate ? "update" : "create")}
        title={editTitle || event?.title}
        message={
          isUpdate
            ? t("Updating calendar event…")
            : t("Creating calendar event…")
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
    return (
      <CalendarEventSuccessCard
        event={ev}
        title={editTitle || event?.title}
        action={action}
        provider={data.provider}
      />
    );
  }

  if (state === "cancelled") {
    return (
      <CalendarEventCancelledCard
        title={editTitle || event?.title}
        provider={data.provider}
        action={data.action === "update" ? "update" : "create"}
      />
    );
  }

  const whenLabel = formatWhen(
    fromDatetimeLocalToISO(editStartTime),
    fromDatetimeLocalToISO(editEndTime)
  );
  const attendees = editAttendees
    .split(/[,;]/)
    .map((entry) => entry.trim())
    .filter(Boolean);

  return (
    <ApprovalCard
      header={calendarHeader(
        data.provider,
        data.action === "update" ? "update" : "create"
      )}
      pendingId={data.pendingId}
      title={editTitle.trim() || t("Untitled event")}
      description={whenLabel ?? t("Choose a start and end time")}
      editing={editing}
      onToggleEdit={() => setEditing((current) => !current)}
      error={error}
      approveLabel={
        data.action === "update" ? t("Update event") : t("Create event")
      }
      approveDisabled={
        state !== "pending" ||
        !editTitle.trim() ||
        !editStartTime ||
        !editEndTime
      }
      busy={state !== "pending"}
      onApprove={() => void handleConfirm()}
      onCancel={() => void handleCancel()}
      editor={
        <ChatFieldGrid>
          <ChatField label={t("Title")} full>
            <Input
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder={t("Event title")}
              className={chatInputClass}
            />
          </ChatField>
          <ChatField label={t("Start")}>
            <Input
              type="datetime-local"
              value={editStartTime}
              onChange={(e) => setEditStartTime(e.target.value)}
              className={chatInputClass}
            />
          </ChatField>
          <ChatField label={t("End")}>
            <Input
              type="datetime-local"
              value={editEndTime}
              onChange={(e) => setEditEndTime(e.target.value)}
              className={chatInputClass}
            />
          </ChatField>
          <ChatField label={t("Attendees (comma-separated emails)")} full>
            <Input
              value={editAttendees}
              onChange={(e) => setEditAttendees(e.target.value)}
              placeholder="email@example.com, other@example.com"
              className={chatInputClass}
            />
          </ChatField>
          <ChatField label={t("Location")}>
            <Input
              value={editLocation}
              onChange={(e) => setEditLocation(e.target.value)}
              placeholder={t("Meeting room or address")}
              className={chatInputClass}
            />
          </ChatField>
          <ChatField label={t("Description")} full>
            <textarea
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              placeholder={t("Add details…")}
              rows={2}
              className={chatTextareaClass}
            />
          </ChatField>
        </ChatFieldGrid>
      }
    >
      {!editing && (editLocation || editDescription) ? (
        <p
          dir="auto"
          className="mt-2 line-clamp-2 text-small leading-5 text-muted-foreground"
        >
          {[editLocation, editDescription].filter(Boolean).join(" · ")}
        </p>
      ) : null}
      {!editing && attendees.length > 0 ? (
        <PropList>
          {attendees.slice(0, 4).map((attendee) => (
            <PropChip key={attendee}>{attendee}</PropChip>
          ))}
          {attendees.length > 4 ? (
            <PropChip>
              {t("+{count} more", { count: attendees.length - 4 })}
            </PropChip>
          ) : null}
        </PropList>
      ) : null}
    </ApprovalCard>
  );
}

function formatWhen(startISO: string, endISO: string): string | null {
  if (!startISO) return null;
  const start = new Date(startISO);
  if (isNaN(start.getTime())) return null;
  const startLabel = start.toLocaleString(getIntlLocale(), {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const end = endISO ? new Date(endISO) : null;
  if (!end || isNaN(end.getTime())) return startLabel;
  return `${startLabel} – ${end.toLocaleString(getIntlLocale(), {
    hour: "numeric",
    minute: "2-digit",
  })}`;
}
