import { useEffect, useRef, useState } from "react";
import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import { Button } from "@renderer/components/ui/button";
import {
  ChatCard,
  ChatCardBody,
  ChatCardFooter,
  ChatCardLink,
  ChatCardMeta,
  ChatCardNotice,
  ChatCardTitle,
  PropChip,
  PropList,
  StatusPill,
} from "@renderer/features/chat/components/chat-card";
import type {
  BookingActionPreviewArtifactData,
  BookingRescheduleLinkArtifactData,
} from "@renderer/features/chat/components/types";
import { safeHttpUrl } from "@renderer/features/chat/lib/safe-http-url";
import type { BookingProvider } from "@shared/types";
import type {
  BookingActionKind,
  BookingSummary,
} from "@shared/types/calendar-actions";
import {
  ActionCardHeader,
  ActionStateCard,
  type ActionHeaderInfo,
} from "./action-card-states";
import { ApprovalCard } from "./approval-card";
import { TaskExecutionProgress } from "./task-execution-progress";

type ConfirmFn = (
  pendingId: string,
  confirmed: boolean,
  modifications?: Record<string, unknown>
) => Promise<{
  success: boolean;
  result?: Record<string, unknown>;
  error?: string;
}>;

const PROVIDER_LABELS: Record<BookingProvider, string> = {
  calendly: "Calendly",
  calcom: "Cal.com",
};

export function bookingProviderLabel(provider: unknown): string {
  return provider === "calcom"
    ? PROVIDER_LABELS.calcom
    : PROVIDER_LABELS.calendly;
}

export function bookingActionHeader(
  provider: unknown,
  action: BookingActionKind | undefined
): ActionHeaderInfo {
  const verb =
    action === "book_meeting"
      ? t("Book meeting")
      : action === "cancel"
        ? t("Cancel booking")
        : action === "reschedule"
          ? t("Reschedule booking")
          : t("Create scheduling link");
  return {
    provider: provider === "calcom" ? "calcom" : "calendly",
    verb,
    target: bookingProviderLabel(provider),
  };
}

function parseDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "Tue, Oct 21, 3:00 PM – 3:30 PM" in the user's own time zone. */
export function formatBookingTime(
  start: unknown,
  end?: unknown,
  timeZone?: string
): string | null {
  const startDate = parseDate(start);
  if (!startDate) return null;
  try {
    const startLabel = new Intl.DateTimeFormat(getIntlLocale(), {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      ...(timeZone ? { timeZone } : {}),
    }).format(startDate);
    const endDate = parseDate(end);
    if (!endDate) return startLabel;
    const endLabel = new Intl.DateTimeFormat(getIntlLocale(), {
      hour: "numeric",
      minute: "2-digit",
      ...(timeZone ? { timeZone } : {}),
    }).format(endDate);
    return `${startLabel} – ${endLabel}`;
  } catch {
    return null;
  }
}

function localTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function asBooking(value: unknown): BookingSummary | null {
  const record = asRecord(value);
  return record && typeof record.startTime === "string"
    ? (record as unknown as BookingSummary)
    : null;
}

/**
 * Follow-up the agent receives from "Send a scheduling link instead". It names
 * the event type and invitee so the agent can prepare the link without asking.
 */
export function buildSchedulingLinkFallbackMessage(
  data: Pick<
    BookingActionPreviewArtifactData,
    "eventTypeName" | "invitee" | "provider"
  >
): string {
  const eventType = data.eventTypeName?.trim();
  const provider = data.provider ? bookingProviderLabel(data.provider) : null;
  const target = eventType
    ? `a scheduling link for "${eventType}"`
    : "a scheduling link for the same event type";
  const via = provider ? ` on ${provider}` : "";
  const invitee = data.invitee?.email
    ? ` so ${data.invitee.name?.trim() || data.invitee.email} (${data.invitee.email}) can pick a time`
    : "";
  return `Booking directly didn't work. Create ${target}${via} instead${invitee}.`;
}

function CopyLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    []
  );

  const copy = async () => {
    try {
      await window.collabute.clipboard.writeText(url);
      setCopied(true);
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="h-[30px] px-3 text-small"
      onClick={() => void copy()}
      aria-live="polite"
    >
      <HugeiconsIcon
        icon={copied ? Tick02Icon : Copy01Icon}
        aria-hidden="true"
      />
      {copied ? t("Copied") : t("Copy link")}
    </Button>
  );
}

function LinkPreview({ url }: { url: string }) {
  return (
    <p
      dir="ltr"
      title={url}
      className="mt-2 truncate rounded-lg border border-border bg-chat-inset px-2.5 py-1.5 font-mono text-xs text-foreground"
    >
      {url}
    </p>
  );
}

function FallbackButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="h-[30px] px-3 text-small"
      onClick={onClick}
    >
      {t("Send a scheduling link instead")}
    </Button>
  );
}

function PreviewDetails({ data }: { data: BookingActionPreviewArtifactData }) {
  const local = localTimeZone();
  const zone = asString(data.timeZone);
  const showTheirTime = Boolean(zone && local && zone !== local);

  if (data.action === "create_scheduling_link") {
    return (
      <PropList>
        <PropChip>
          {data.singleUse === false
            ? t("Reusable link")
            : t("Single-use link: works for one booking")}
        </PropChip>
      </PropList>
    );
  }

  if (data.action === "book_meeting") {
    const guests = (data.guests ?? []).filter(Boolean);
    const theirTime = showTheirTime
      ? formatBookingTime(data.startTime, data.endTime, zone)
      : null;
    return (
      <>
        {data.invitee ? (
          <ChatCardMeta dir="auto">
            {data.invitee.name?.trim()
              ? t("With {name} ({email})", {
                  name: data.invitee.name.trim(),
                  email: data.invitee.email,
                })
              : t("With {email}", { email: data.invitee.email })}
          </ChatCardMeta>
        ) : null}
        {theirTime ? (
          <ChatCardMeta>
            {t("Their time: {time} ({zone})", { time: theirTime, zone })}
          </ChatCardMeta>
        ) : null}
        {guests.length > 0 ? (
          <PropList aria-label={t("Guests")}>
            {guests.slice(0, 4).map((guest) => (
              <PropChip key={guest}>{guest}</PropChip>
            ))}
            {guests.length > 4 ? (
              <PropChip>
                {t("+{count} more", { count: guests.length - 4 })}
              </PropChip>
            ) : null}
          </PropList>
        ) : null}
      </>
    );
  }

  if (data.action === "cancel") {
    return (
      <>
        <ChatCardNotice tone="warning">
          {t(
            "Cancel this booking? The invitee is notified and the time frees up."
          )}
        </ChatCardNotice>
        {asString(data.reason) ? (
          <ChatCardMeta dir="auto">
            {t("Reason: {reason}", { reason: data.reason ?? "" })}
          </ChatCardMeta>
        ) : null}
      </>
    );
  }

  if (data.action === "reschedule") {
    const current = formatBookingTime(data.currentStartTime);
    return current ? (
      <ChatCardMeta>{t("Currently {time}", { time: current })}</ChatCardMeta>
    ) : null;
  }

  return null;
}

function previewTitle(data: BookingActionPreviewArtifactData): string {
  if (data.action === "cancel" || data.action === "reschedule") {
    return (
      asString(data.bookingTitle) ??
      asString(data.eventTypeName) ??
      t("Booked meeting")
    );
  }
  return asString(data.eventTypeName) ?? t("Booking");
}

function previewDescription(
  data: BookingActionPreviewArtifactData
): string | undefined {
  if (data.action === "create_scheduling_link") return undefined;
  if (data.action === "reschedule") {
    const next = formatBookingTime(data.startTime, data.endTime);
    return next ? t("Move to {time}", { time: next }) : undefined;
  }
  if (data.action === "cancel") {
    return (
      formatBookingTime(data.currentStartTime ?? data.startTime) ?? undefined
    );
  }
  return formatBookingTime(data.startTime, data.endTime) ?? undefined;
}

function approveLabel(action: BookingActionKind | undefined): string {
  switch (action) {
    case "book_meeting":
      return t("Book meeting");
    case "cancel":
      return t("Cancel booking");
    case "reschedule":
      return t("Reschedule");
    case "create_scheduling_link":
    default:
      return t("Create link");
  }
}

function executingMessage(action: BookingActionKind | undefined): string {
  switch (action) {
    case "book_meeting":
      return t("Booking the meeting…");
    case "cancel":
      return t("Cancelling the booking…");
    case "reschedule":
      return t("Rescheduling…");
    case "create_scheduling_link":
    default:
      return t("Creating the link…");
  }
}

function SuccessResult({
  data,
  result,
}: {
  data: BookingActionPreviewArtifactData;
  result: Record<string, unknown>;
}) {
  const action = (asString(result.action) ?? data.action) as
    | BookingActionKind
    | undefined;
  const provider = result.provider ?? data.provider;
  const header = bookingActionHeader(provider, action);
  const message = asString(result.message);
  const booking = asBooking(result.booking);

  if (action === "create_scheduling_link") {
    const url = safeHttpUrl(result.schedulingUrl);
    const singleUse = result.singleUse !== false;
    return (
      <ActionStateCard
        header={header}
        state="succeeded"
        title={asString(result.eventTypeName) ?? previewTitle(data)}
        message={message ?? t("Scheduling link ready")}
        detail={
          singleUse ? t("Single-use link: works for one booking") : undefined
        }
        actions={
          url ? (
            <>
              <ChatCardLink href={url}>{t("Open")}</ChatCardLink>
              <CopyLinkButton url={url} />
            </>
          ) : null
        }
      >
        {url ? <LinkPreview url={url} /> : null}
      </ActionStateCard>
    );
  }

  if (action === "book_meeting") {
    const when = formatBookingTime(
      booking?.startTime ?? data.startTime,
      booking?.endTime ?? data.endTime
    );
    const meetingUrl = safeHttpUrl(booking?.meetingUrl);
    return (
      <ActionStateCard
        header={header}
        state="succeeded"
        title={booking?.title ?? previewTitle(data)}
        message={message ?? t("Meeting booked")}
        actions={
          meetingUrl ? (
            <ChatCardLink href={meetingUrl}>
              {t("Open meeting link")}
            </ChatCardLink>
          ) : null
        }
      >
        {when ? (
          <ChatCardMeta>{t("Booked for {time}", { time: when })}</ChatCardMeta>
        ) : null}
      </ActionStateCard>
    );
  }

  if (action === "cancel") {
    const when = formatBookingTime(
      booking?.startTime ?? data.currentStartTime ?? data.startTime
    );
    return (
      <ActionStateCard
        header={header}
        state="succeeded"
        title={booking?.title ?? previewTitle(data)}
        message={t("Cancelled")}
        detail={message}
      >
        {when ? <ChatCardMeta>{when}</ChatCardMeta> : null}
      </ActionStateCard>
    );
  }

  // Cal.com reschedule: either moved, or handed back a reschedule link.
  const rescheduleUrl = safeHttpUrl(result.rescheduleUrl);
  const linkMode = result.mode === "link";
  const when = formatBookingTime(
    booking?.startTime ?? data.startTime,
    booking?.endTime ?? data.endTime
  );
  return (
    <ActionStateCard
      header={header}
      state="succeeded"
      title={booking?.title ?? previewTitle(data)}
      message={
        message ?? (linkMode ? t("Reschedule link ready") : t("Rescheduled"))
      }
      actions={
        linkMode && rescheduleUrl ? (
          <>
            <ChatCardLink href={rescheduleUrl}>
              {t("Open reschedule page")}
            </ChatCardLink>
            <CopyLinkButton url={rescheduleUrl} />
          </>
        ) : null
      }
    >
      {!linkMode && when ? (
        <ChatCardMeta>{t("Now {time}", { time: when })}</ChatCardMeta>
      ) : null}
    </ActionStateCard>
  );
}

interface BookingActionCardProps {
  data: BookingActionPreviewArtifactData;
  onConfirm: ConfirmFn;
  /** Sends a chat message as the user (used by the scheduling-link fallback). */
  onSendFollowUp?: (message: string) => void;
}

/** Calendly / Cal.com writes: preview → approve or cancel → working → result. */
export function BookingActionCard({
  data,
  onConfirm,
  onSendFollowUp,
}: BookingActionCardProps) {
  const [localError, setLocalError] = useState<string | null>(null);
  const [fallbackSent, setFallbackSent] = useState(false);
  const state = data.confirmationState ?? "pending";
  const result = asRecord(data.confirmationResult);
  const header = bookingActionHeader(data.provider, data.action);
  const destructive = data.action === "cancel" || data.destructive === true;

  const sendFallback = onSendFollowUp
    ? () => {
        if (fallbackSent) return;
        setFallbackSent(true);
        onSendFollowUp(buildSchedulingLinkFallbackMessage(data));
      }
    : undefined;

  const failure = (message: string, fallback: unknown) => (
    <ActionStateCard
      header={header}
      state="failed"
      title={data.action ? previewTitle(data) : undefined}
      message={message}
      actions={
        fallback === "create_scheduling_link" && sendFallback ? (
          <FallbackButton onClick={sendFallback} />
        ) : null
      }
    />
  );

  if (data.error) {
    return failure(data.error, data.fallback);
  }

  if (state === "executing") {
    return (
      <TaskExecutionProgress
        header={header}
        title={previewTitle(data)}
        message={executingMessage(data.action)}
      />
    );
  }

  const resultError = asString(result?.error);
  if (
    (state === "cancelled" || state === "failed") &&
    (resultError || data.confirmationError)
  ) {
    return failure(
      resultError ?? data.confirmationError ?? t("Something went wrong."),
      result?.fallback
    );
  }

  if (state === "done" && result && !resultError) {
    return <SuccessResult data={data} result={result} />;
  }

  if (state === "cancelled") {
    return (
      <ActionStateCard
        header={header}
        state="cancelled"
        title={previewTitle(data)}
        message={t("Booking action cancelled")}
        detail={t("No changes were made.")}
      />
    );
  }

  if (!data.pendingId) return null;
  const pendingId = data.pendingId;
  const error = asString(data.confirmationError) ?? localError ?? undefined;
  const retryFallback =
    result?.fallback === "create_scheduling_link" && sendFallback;

  const confirm = async (confirmed: boolean) => {
    setLocalError(null);
    try {
      const response = await onConfirm(pendingId, confirmed);
      if (!response.success && confirmed) {
        setLocalError(response.error ?? t("Something went wrong."));
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t("Unknown error"));
    }
  };

  return (
    <ApprovalCard
      header={header}
      pendingId={pendingId}
      title={previewTitle(data)}
      description={previewDescription(data)}
      error={error}
      tone={destructive ? "destructive" : "default"}
      approveLabel={approveLabel(data.action)}
      cancelLabel={data.action === "cancel" ? t("Keep booking") : t("Cancel")}
      busy={state !== "pending"}
      onApprove={() => void confirm(true)}
      onCancel={() => void confirm(false)}
    >
      <PreviewDetails data={data} />
      {retryFallback ? (
        <div className="mt-2">
          <FallbackButton onClick={retryFallback} />
        </div>
      ) : null}
    </ApprovalCard>
  );
}

/** Calendly has no reschedule API: open its page or copy the link. */
export function BookingRescheduleLinkCard({
  data,
}: {
  data: BookingRescheduleLinkArtifactData;
}) {
  const header = bookingActionHeader(data.provider, "reschedule");
  const title = asString(data.bookingTitle) ?? t("Booked meeting");
  const current = formatBookingTime(data.currentStartTime);
  const url = safeHttpUrl(data.rescheduleUrl);

  if (data.error || !url) {
    return (
      <ActionStateCard
        header={header}
        state="failed"
        title={title}
        message={
          asString(data.error) ??
          t("Calendly didn't return a reschedule link for this booking.")
        }
      >
        {current ? <ChatCardMeta>{current}</ChatCardMeta> : null}
      </ActionStateCard>
    );
  }

  return (
    <ChatCard state="idle">
      <ActionCardHeader
        header={header}
        status={<StatusPill tone="neutral">{t("Link")}</StatusPill>}
      />
      <ChatCardBody>
        <ChatCardTitle dir="auto">{title}</ChatCardTitle>
        {current ? (
          <ChatCardMeta>
            {t("Currently {time}", { time: current })}
          </ChatCardMeta>
        ) : null}
        <ChatCardMeta>
          {t("Calendly reschedules on its own page. Pick a new time there.")}
        </ChatCardMeta>
      </ChatCardBody>
      <ChatCardFooter>
        <CopyLinkButton url={url} />
        <ChatCardLink href={url}>{t("Open reschedule page")}</ChatCardLink>
      </ChatCardFooter>
    </ChatCard>
  );
}
