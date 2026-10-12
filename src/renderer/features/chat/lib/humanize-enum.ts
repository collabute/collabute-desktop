import { t } from "@renderer/lib/i18n";

/** Known task priority/status enums, translated for display. */
const ENUM_LABELS: Record<string, string> = {
  URGENT: t("Urgent"),
  HIGH: t("High"),
  MEDIUM: t("Medium"),
  LOW: t("Low"),
  NONE: t("None"),
  NO_PRIORITY: t("No priority"),
  BACKLOG: t("Backlog"),
  TODO: t("Todo"),
  IN_PROGRESS: t("In progress"),
  IN_REVIEW: t("In review"),
  DONE: t("Done"),
  CANCELLED: t("Cancelled"),
  CANCELED: t("Canceled"),
};

/** "IN_PROGRESS" → "In progress"; leaves ordinary text alone. */
export function humanizeEnum(value: string): string {
  if (!/^[A-Z][A-Z0-9_]+$/.test(value)) return value;
  const known = ENUM_LABELS[value];
  if (known) return known;
  const words = value.toLowerCase().replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
