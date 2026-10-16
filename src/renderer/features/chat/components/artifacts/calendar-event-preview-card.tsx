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
import { ActionStateCard } from "./action-card-states";
import {
  calendarIntegrationType,
  calendarProviderLabel,
  useCaldavCalendarSource,
  type CaldavCalendarSource,
} from "./calendar-provider-display";
import {
  ChatCardMeta,
  ChatCardNotice,
  ChatField,
  ChatFieldGrid,
  PropChip,
  PropList,
  chatInputClass,
  chatTextareaClass,
} from "@renderer/features/chat/components/chat-card";
import { Input } from "@renderer/components/ui/input";
import type { CaldavCalendarExecutedResult } from "@shared/types/calendar-actions";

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
  const providerLabel = calendarProviderLabel(data.provider);
  const isCaldav = data.provider === "caldav";
  const isDelete = data.action === "delete";
  const action: "create" | "update" | "delete" =
    data.action === "update" || data.action === "delete"
      ? data.action
      : "create";
  const source = useCaldavCalendarSource(data.provider, data.calendarName);
  const header = calendarHeader(data.provider, action, {
    calendarName: data.calendarName,
    source,
  });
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

      // CalDAV ignores modifications server-side, so it has no editor and
      // sends none.
      if (!isCaldav && (hasEdits || data.action === "update")) {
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
        action={action}
        calendarName={data.calendarName}
        source={source}
        calendars={data.calendars}
      />
    );
  }

  if (data.notConnected) {
    const integrationType = calendarIntegrationType(data.provider);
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
    return (
      <TaskExecutionProgress
        header={header}
        title={editTitle || event?.title}
        message={
          action === "update"
            ? t("Updating calendar event…")
            : action === "delete"
              ? t("Deleting calendar event…")
              : t("Creating calendar event…")
        }
      />
    );
  }

  if (state === "done" && result && isCaldavExecutedResult(result)) {
    return (
      <CaldavEventResultCard
        result={result}
        fallbackTitle={editTitle || event?.title}
        source={source}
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
        action={action}
        calendarName={data.calendarName}
        source={source}
      />
    );
  }

  if (isDelete) {
    const series = data.applyToSeries === true;
    return (
      <ApprovalCard
        header={header}
        pendingId={data.pendingId}
        title={event?.title?.trim() || t("Untitled event")}
        description={
          formatWhen(event?.startTime ?? "", event?.endTime ?? "") ?? undefined
        }
        error={error}
        tone="destructive"
        approveLabel={series ? t("Delete series") : t("Delete event")}
        approveDisabled={state !== "pending"}
        busy={state !== "pending"}
        onApprove={() => void handleConfirm()}
        onCancel={() => void handleCancel()}
      >
        <ChatCardNotice tone="warning">
          {series
            ? t(
                "Delete every event in this repeating series from your calendar? This can't be undone."
              )
            : t("Delete this event from your calendar?")}
        </ChatCardNotice>
        {event?.location ? (
          <p
            dir="auto"
            className="mt-2 line-clamp-1 text-small leading-5 text-muted-foreground"
          >
            {event.location}
          </p>
        ) : null}
      </ApprovalCard>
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

  const localTimeZone = getLocalTimeZone();
  const eventTimeZone = event?.timeZone?.trim();
  const showTimeZone =
    isCaldav && Boolean(eventTimeZone) && eventTimeZone !== localTimeZone;

  return (
    <ApprovalCard
      header={header}
      pendingId={data.pendingId}
      title={editTitle.trim() || t("Untitled event")}
      description={whenLabel ?? t("Choose a start and end time")}
      editing={isCaldav ? false : editing}
      onToggleEdit={
        isCaldav ? undefined : () => setEditing((current) => !current)
      }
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
        isCaldav ? undefined : (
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
        )
      }
    >
      {isCaldav && data.action === "update" && data.applyToSeries ? (
        <ChatCardNotice tone="info">
          {t("Changes apply to every event in this repeating series.")}
        </ChatCardNotice>
      ) : null}
      {showTimeZone ? (
        <PropList>
          <PropChip>{t("Time zone: {zone}", { zone: eventTimeZone })}</PropChip>
        </PropList>
      ) : null}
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

function getLocalTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

type CaldavExecutedSuccess = Extract<
  CaldavCalendarExecutedResult,
  { message: string }
>;

/** Successful CalDAV result; failures arrive as a confirmation error instead. */
export function isCaldavExecutedResult(
  result: Record<string, unknown>
): result is CaldavExecutedSuccess & Record<string, unknown> {
  return (
    result.type === "calendar_executed" &&
    result.provider === "caldav" &&
    typeof result.error !== "string" &&
    Boolean(result.event) &&
    typeof result.event === "object"
  );
}

function CaldavEventResultCard({
  result,
  fallbackTitle,
  source,
}: {
  result: CaldavExecutedSuccess;
  fallbackTitle?: string;
  source?: CaldavCalendarSource;
}) {
  const calendarName = result.event.calendar?.name ?? result.calendarName;
  const when = formatWhen(result.event.startTime, result.event.endTime);
  return (
    <ActionStateCard
      header={calendarHeader("caldav", result.action, {
        calendarName,
        source,
      })}
      state="succeeded"
      title={result.event.title || fallbackTitle || t("Calendar event")}
      message={
        result.message ||
        (result.action === "delete"
          ? t("Event deleted")
          : result.action === "update"
            ? t("Event updated")
            : t("Event created"))
      }
    >
      {when ? <ChatCardMeta className="mt-0.5">{when}</ChatCardMeta> : null}
    </ActionStateCard>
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
