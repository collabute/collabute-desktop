import { getIntlLocale, t } from "@renderer/lib/i18n";

/** "just now", "5m ago", "3h ago", "2d ago", then a short date. */
export function formatRelativeTime(
  timestamp: string | null | undefined,
  now = Date.now()
): string | null {
  if (!timestamp) return null;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;

  const diffMs = Math.max(0, now - date.getTime());
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return t("just now");
  if (diffMins < 60) return t("{count}m ago", { count: diffMins });
  if (diffHours < 24) return t("{count}h ago", { count: diffHours });
  if (diffDays < 7) return t("{count}d ago", { count: diffDays });

  return date.toLocaleDateString(getIntlLocale());
}
