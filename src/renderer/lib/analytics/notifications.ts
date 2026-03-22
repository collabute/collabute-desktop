import type {
  InboxNotification,
  NativeNotificationEvent,
} from "../../../shared/types";
import { NOTIFICATION_EVENTS, type AnalyticsEventName } from "./events";

export function mapNotificationEventToAnalytics(
  event: NativeNotificationEvent,
): AnalyticsEventName[] {
  const analyticsEvents: AnalyticsEventName[] = [NOTIFICATION_EVENTS.DISPLAYED];

  if (event.surface === "native") {
    analyticsEvents.push(NOTIFICATION_EVENTS.DISPLAYED_BANNER);
    if (event.hasSound) {
      analyticsEvents.push(NOTIFICATION_EVENTS.DISPLAYED_SOUND);
    }
  } else if (event.surface === "inbox") {
    analyticsEvents.push(NOTIFICATION_EVENTS.DISPLAYED_BADGE);
  }

  if (event.notificationType === "meeting-starting") {
    analyticsEvents.push(NOTIFICATION_EVENTS.MEETING_STARTING);
  }
  if (event.notificationType === "processing-complete") {
    analyticsEvents.push(NOTIFICATION_EVENTS.PROCESSING_COMPLETE);
  }
  if (event.notificationType === "tickets-ready") {
    analyticsEvents.push(NOTIFICATION_EVENTS.TICKETS_READY);
  }
  if (event.notificationType === "assignment-received") {
    analyticsEvents.push(NOTIFICATION_EVENTS.ASSIGNMENT_RECEIVED);
  }
  if (event.notificationType === "error") {
    analyticsEvents.push(NOTIFICATION_EVENTS.ERROR_OCCURRED);
  }

  return analyticsEvents;
}

export function mapInboxNotificationToEvent(
  notification: InboxNotification,
): NativeNotificationEvent {
  let notificationType: NativeNotificationEvent["notificationType"] = "generic";

  switch (notification.type) {
    case "TRANSCRIPT_READY":
      notificationType = "processing-complete";
      break;
    case "SUGGESTION_CREATED":
      notificationType = "tickets-ready";
      break;
    case "VERCEL_DEPLOY_FAILED":
    case "VERCEL_RUNTIME_ERROR_SPIKE":
      notificationType = "error";
      break;
    default:
      notificationType = "generic";
      break;
  }

  return {
    type: "shown",
    notificationType,
    surface: "inbox",
    title: notification.title,
    eventId: notification.id,
    meetingId:
      notification.sourceType === "MEETING" ? notification.sourceId ?? undefined : undefined,
  };
}

export function getNotificationAnalyticsProperties(
  event: NativeNotificationEvent,
): Record<string, unknown> {
  return {
    notificationType: event.notificationType,
    surface: event.surface,
    title: event.title,
    meetingId: event.meetingId,
    eventId: event.eventId,
    actionId: event.actionId,
  };
}
