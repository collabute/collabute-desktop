import { t } from "@renderer/lib/i18n";
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_DELIVERY_MODES,
  type NotificationCategory,
  type NotificationDeliveryMode,
  type NotificationPreference,
  type NotificationPreferencesResponse,
  type UpdateNotificationPreferencesInput,
} from "@shared/types";

export const NOTIFICATION_CATEGORY_OPTIONS: Array<{
  id: NotificationCategory;
  label: string;
  description: string;
}> = [
  {
    id: "MEETING_SUMMARY",
    label: t("Meeting summaries"),
    description: t("Completed summaries, transcripts, and meeting overviews."),
  },
  {
    id: "TICKET_UPDATE",
    label: t("Ticket updates"),
    description: t("Task suggestions, approvals, and provider ticket changes."),
  },
  {
    id: "BLOCKER_ALERT",
    label: t("Blocker alerts"),
    description: t("Important blockers found in meetings and follow-up work."),
  },
  {
    id: "INTEGRATIONS",
    label: t("Connectors"),
    description: t(
      "Connections and disconnections for Slack, Teams, Google, Microsoft, and Notion."
    ),
  },
  {
    id: "AGENT_MESSAGES",
    label: t("Messages from agents"),
    description: t("Notes Flow and your coding agents send you."),
  },
];

export const NOTIFICATION_DELIVERY_OPTIONS: Array<{
  id: NotificationDeliveryMode;
  label: string;
  description: string;
}> = [
  {
    id: "IMMEDIATE",
    label: t("Immediate"),
    description: t("Show as soon as it is ready."),
  },
  {
    id: "BATCHED",
    label: t("Batched"),
    description: t("Collect into an hourly digest."),
  },
  {
    id: "OFF",
    label: t("Off"),
    description: t("Do not create notifications."),
  },
];

/**
 * The gateway sends messages from agents right away even when their category
 * is Batched, because a digest would drop the sender and the link. So that row
 * offers only Immediate and Off.
 */
const IMMEDIATE_ONLY_CATEGORIES = new Set<NotificationCategory>([
  "AGENT_MESSAGES",
]);

/** The delivery choices a category's row offers. */
export function getNotificationDeliveryOptions(category: NotificationCategory) {
  return IMMEDIATE_ONLY_CATEGORIES.has(category)
    ? NOTIFICATION_DELIVERY_OPTIONS.filter((option) => option.id !== "BATCHED")
    : NOTIFICATION_DELIVERY_OPTIONS;
}

/** Shows and saves Batched as Immediate for categories that can't batch. */
export function toEffectiveDeliveryMode(
  category: NotificationCategory,
  deliveryMode: NotificationDeliveryMode
): NotificationDeliveryMode {
  return deliveryMode === "BATCHED" && IMMEDIATE_ONLY_CATEGORIES.has(category)
    ? "IMMEDIATE"
    : deliveryMode;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferencesResponse =
  {
    preferences: NOTIFICATION_CATEGORY_OPTIONS.map((option) => ({
      category: option.id,
      deliveryMode: "IMMEDIATE",
      updatedAt: null,
    })),
  };

/**
 * Keeps only the categories the gateway returned, in display order. An older
 * gateway doesn't know newer categories (such as AGENT_MESSAGES) and rejects a
 * save that includes them, so the settings screen shows and sends only these.
 */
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
        deliveryMode: toEffectiveDeliveryMode(
          preference.category,
          preference.deliveryMode
        ),
        updatedAt:
          typeof preference.updatedAt === "string"
            ? preference.updatedAt
            : null,
      });
    }
  }

  return {
    preferences: NOTIFICATION_CATEGORIES.flatMap((category) => {
      const preference = incoming.get(category);
      return preference ? [preference] : [];
    }),
  };
}

/** The category rows the server knows about, in display order. */
export function getNotificationCategoryOptions(
  response: NotificationPreferencesResponse
) {
  const supported = new Set(
    response.preferences.map((preference) => preference.category)
  );
  return NOTIFICATION_CATEGORY_OPTIONS.filter((option) =>
    supported.has(option.id)
  );
}

/** A save body holding only the categories the server returned. */
export function toNotificationPreferencesInput(
  response: NotificationPreferencesResponse,
  deliveryModes: Partial<Record<NotificationCategory, NotificationDeliveryMode>>
): UpdateNotificationPreferencesInput {
  return {
    preferences: getNotificationCategoryOptions(response).map((option) => ({
      category: option.id,
      deliveryMode: toEffectiveDeliveryMode(
        option.id,
        deliveryModes[option.id] ?? "IMMEDIATE"
      ),
    })),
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
