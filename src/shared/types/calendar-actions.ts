/**
 * Chat payloads for CalDAV event writes and Calendly / Cal.com booking
 * actions, as returned by meeting-service tools and `POST /chat/confirm-action`.
 * Previews arrive as tool results; `*_executed` shapes arrive as the confirm
 * response's `result`.
 */
import type { BookingProvider } from "./index";

export type BookingActionKind =
  | "create_scheduling_link"
  | "book_meeting"
  | "cancel"
  | "reschedule";

/** CalDAV `calendar_executed` result. The Outlook shape is unchanged. */
export type CaldavCalendarExecutedResult =
  | {
      type: "calendar_executed";
      action: "create" | "update" | "delete";
      provider: "caldav";
      calendarName: string;
      message: string;
      event: {
        calendarEventId: string | null;
        externalEventId: string;
        calendar: { id: string; name: string };
        title: string;
        startTime: string;
        endTime: string;
        location: string | null;
        description: string | null;
        attendees: string[];
      };
    }
  | {
      type: "calendar_executed";
      action: "create" | "update" | "delete";
      provider: "caldav";
      calendarName?: string;
      disabled?: true;
      code:
        | "not_found"
        | "read_only"
        | "needs_reauth"
        | "conflict"
        | "recurring"
        | "failed";
      error: string;
    };

export interface BookingActionPreviewPayload {
  type: "booking_action_preview";
  pendingId?: string;
  requiresConfirmation?: boolean;
  action?: BookingActionKind;
  provider?: BookingProvider;
  /** True only for cancel. */
  destructive?: boolean;
  eventTypeName?: string;
  singleUse?: boolean;
  /** Book: the chosen slot. Reschedule: the new time. */
  startTime?: string;
  endTime?: string;
  timeZone?: string;
  invitee?: { name: string; email: string };
  guests?: string[];
  bookingId?: string;
  bookingTitle?: string;
  currentStartTime?: string;
  reason?: string;
  /** Set when the tool refused at prepare time. */
  error?: string;
  fallback?: "create_scheduling_link";
}

/** Calendly has no reschedule API: the agent hands back the booking's link. */
export interface BookingRescheduleLinkPayload {
  type: "booking_reschedule_link";
  provider: "calendly";
  bookingId: string;
  bookingTitle: string;
  currentStartTime: string;
  rescheduleUrl: string | null;
  error?: string;
}

export interface BookingSummary {
  bookingId: string;
  provider: BookingProvider;
  title: string;
  status: string;
  startTime: string;
  endTime: string;
  meetingUrl: string | null;
  rescheduleUrl: string | null;
  cancelUrl: string | null;
}

export type BookingExecutedFailureCode =
  | "not_connected"
  | "not_found"
  | "plan_required"
  | "slot_unavailable"
  | "unsupported"
  | "failed";

export type BookingExecutedResult =
  | {
      type: "booking_executed";
      action: "create_scheduling_link";
      provider: BookingProvider;
      schedulingUrl: string;
      singleUse: boolean;
      eventTypeName?: string;
      message: string;
    }
  | {
      type: "booking_executed";
      action: "book_meeting";
      provider: BookingProvider;
      booking: BookingSummary | null;
      externalBookingId: string;
      message: string;
    }
  | {
      type: "booking_executed";
      action: "cancel";
      provider: BookingProvider;
      cancelled: true;
      booking: BookingSummary | null;
      message: string;
    }
  | {
      type: "booking_executed";
      action: "reschedule";
      provider: "calcom";
      mode: "rescheduled" | "link";
      booking: BookingSummary | null;
      rescheduleUrl: string | null;
      message: string;
    }
  | {
      type: "booking_executed";
      action: BookingActionKind;
      provider: BookingProvider;
      code: BookingExecutedFailureCode;
      error: string;
      disabled?: true;
      fallback?: "create_scheduling_link";
    };

/** Read-only tool results: the agent's text answers, no card. */
export interface BookingEventTypesResult {
  type: "booking_event_types";
  eventTypes: Array<{
    provider: BookingProvider;
    eventTypeId: string;
    name: string;
    durationMinutes: number | null;
    slug: string | null;
    bookingUrl: string | null;
  }>;
  error?: string;
}

export interface BookingAvailableTimesResult {
  type: "booking_available_times";
  provider?: BookingProvider;
  eventTypeName?: string;
  eventTypeId?: string;
  slots: Array<{ startTime: string }>;
  truncated?: boolean;
  error?: string;
}
