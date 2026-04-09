export function formatRelativeTimeUntil(startTime: string): string {
  const diffMs = new Date(startTime).getTime() - Date.now();
  const totalMinutes = Math.max(0, Math.round(diffMs / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours <= 0) {
    return `in ${minutes}m`;
  }

  if (minutes === 0) {
    return `in ${hours}h`;
  }

  return `in ${hours}h ${minutes}m`;
}

export function formatTimeRange(startTime: string, endTime: string): string {
  const start = new Date(startTime);
  const end = new Date(endTime);

  const formatOptions: Intl.DateTimeFormatOptions = {
    hour: "numeric",
    minute: "2-digit",
  };

  return `${start.toLocaleTimeString(undefined, formatOptions)} - ${end.toLocaleTimeString(undefined, formatOptions)}`;
}

export function formatEventDateLabel(startTime: string, now: Date): string {
  const date = new Date(startTime);
  const today = now.toDateString();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (date.toDateString() === today) {
    return "Today";
  }

  if (date.toDateString() === tomorrow.toDateString()) {
    return "Tomorrow";
  }

  return date.toLocaleDateString(undefined, { weekday: "long" });
}

export function truncateTitle(title: string, maxLength = 26): string {
  const normalized = title.trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength - 2).trimEnd()}..`;
}