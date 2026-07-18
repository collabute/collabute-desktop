import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_DELIVERY_MODES,
  type NotificationCategory,
  type NotificationDeliveryMode,
  type NotificationPreference,
  type NotificationPreferencesResponse,
} from "@shared/types";

export const NOTIFICATION_CATEGORY_OPTIONS: Array<{
  id: NotificationCategory;
  label: string;
  description: string;
}> = [
  {
    id: "MEETING_SUMMARY",
    label: "Meeting summaries",
    description: "Completed summaries, transcripts, and meeting overviews.",
  },
  {
    id: "TICKET_UPDATE",
    label: "Ticket updates",
    description: "Task suggestions, approvals, and provider ticket changes.",
  },
  {
    id: "BLOCKER_ALERT",
    label: "Blocker alerts",
    description: "Important blockers found in meetings and follow-up work.",
  },
  {
    id: "INTEGRATIONS",
    label: "Integrations",
    description: "Connections and disconnections for Slack, Teams, Google, Microsoft, and Notion.",
  },
];

export const NOTIFICATION_DELIVERY_OPTIONS: Array<{
  id: NotificationDeliveryMode;
  label: string;
  description: string;
}> = [
  {
    id: "IMMEDIATE",
    label: "Immediate",
    description: "Show as soon as it is ready.",
  },
  {
    id: "BATCHED",
    label: "Batched",
    description: "Collect into an hourly digest.",
  },
  {
    id: "OFF",
    label: "Off",
    description: "Do not create notifications.",
  },
];

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferencesResponse = {
  preferences: NOTIFICATION_CATEGORY_OPTIONS.map((option) => ({
    category: option.id,
    deliveryMode: "IMMEDIATE",
    updatedAt: null,
  })),
};

export function normalizeNotificationPreferences(
  response: Partial<NotificationPreferencesResponse> | null | undefined
): NotificationPreferencesResponse {
  const incoming = new Map<NotificationCategory, NotificationPreference>();
  for (const preference of response?.preferences ?? []) {
    if (
      isNotificationCategory(preference?.category) &&
      isNotificationDeliveryMode(preference?.deliveryMode)
    ) {
      incoming.set(preference.category, {
        category: preference.category,
        deliveryMode: preference.deliveryMode,
        updatedAt:
          typeof preference.updatedAt === "string" ? preference.updatedAt : null,
      });
    }
  }

  return {
    preferences: NOTIFICATION_CATEGORIES.map(
      (category) =>
        incoming.get(category) ?? {
          category,
          deliveryMode: "IMMEDIATE",
          updatedAt: null,
        }
    ),
  };
}

function isNotificationCategory(value: unknown): value is NotificationCategory {
  return (
    typeof value === "string" &&
    NOTIFICATION_CATEGORIES.includes(value as NotificationCategory)
  );
}

function isNotificationDeliveryMode(
  value: unknown
): value is NotificationDeliveryMode {
  return (
    typeof value === "string" &&
    NOTIFICATION_DELIVERY_MODES.includes(value as NotificationDeliveryMode)
  );
}
