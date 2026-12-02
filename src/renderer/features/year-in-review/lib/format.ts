import {
  createNumberFormat,
  formatNumber,
  getIntlLocale,
  t,
} from "@renderer/lib/i18n";
import { numberingSystemFor } from "@shared/i18n/translate";

const locale = () => getIntlLocale();
const numbering = () => numberingSystemFor(locale());

function dateFormat(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const numberingSystem = numbering();
  return new Intl.DateTimeFormat(
    locale(),
    numberingSystem ? { ...options, numberingSystem } : options
  );
}

/** `YYYY-MM-DD` as a local date (no time-zone shift). */
export function dateOfKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(key);
  return match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : null;
}

/** "Mar 18". */
export function shortDate(key: string): string {
  const date = dateOfKey(key);
  return date
    ? dateFormat({ month: "short", day: "numeric" }).format(date)
    : "";
}

/** "March 18". */
export function longDate(key: string): string {
  const date = dateOfKey(key);
  return date ? dateFormat({ month: "long", day: "numeric" }).format(date) : "";
}

export function monthName(
  index: number,
  style: "long" | "short" | "narrow" = "long"
): string {
  return dateFormat({ month: style }).format(new Date(2026, index, 1));
}

/** 0 = Sunday. */
export function weekdayName(day: number): string {
  // 2026-11-01 was a Sunday.
  return dateFormat({ weekday: "long" }).format(new Date(2026, 10, 1 + day));
}

/** "10 AM". */
export function hourLabel(hour: number): string {
  return dateFormat({ hour: "numeric" }).format(new Date(2026, 0, 1, hour));
}

type DurationFormatter = {
  format: (duration: { hours?: number; minutes?: number }) => string;
};

/** "3 hours, 12 minutes" (long) or "3h 12m" (narrow), in the app language. */
export function formatDuration(
  totalMinutes: number,
  style: "long" | "narrow" = "long"
): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = Math.round(totalMinutes % 60);
  const parts = {
    ...(hours ? { hours } : {}),
    ...(minutes || !hours ? { minutes } : {}),
  };
  const DurationFormat = (
    Intl as unknown as {
      DurationFormat?: new (l: string, o: object) => DurationFormatter;
    }
  ).DurationFormat;
  if (DurationFormat) {
    try {
      const numberingSystem = numbering();
      return new DurationFormat(locale(), {
        style,
        ...(numberingSystem ? { numberingSystem } : {}),
      }).format(parts);
    } catch {
      // Fall through to the plain form.
    }
  }
  if (style === "narrow") {
    return [
      hours ? `${formatNumber(hours)}h` : "",
      minutes || !hours ? `${formatNumber(minutes)}m` : "",
    ]
      .filter(Boolean)
      .join(" ");
  }
  if (hours && minutes) return t("{hours} h {minutes} min", { hours, minutes });
  return hours ? t("{hours} h", { hours }) : t("{minutes} min", { minutes });
}

const compactFormat = () =>
  createNumberFormat({ notation: "compact", maximumFractionDigits: 0 });

/** "149K". */
export function formatCompact(value: number): string {
  return value >= 10_000 ? compactFormat().format(value) : formatNumber(value);
}

/** "84%". */
export function formatPercent(value: number): string {
  return createNumberFormat({
    style: "percent",
    maximumFractionDigits: 0,
  }).format(value / 100);
}

/** "312:04:00" for the recording-style counter. */
export function clockOf(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = Math.round(totalMinutes % 60);
  return `${hours}:${String(minutes).padStart(2, "0")}:00`;
}

/** "Slack, Cursor and Gmail" in the app language. */
export function formatList(items: string[]): string {
  try {
    return new Intl.ListFormat(locale(), { type: "conjunction" }).format(items);
  } catch {
    return items.join(", ");
  }
}

/** Mon–Fri from Jan 1 through `until` (or the year's end). */
export function workdaysSoFar(year: number, until: Date): number {
  const end = until.getFullYear() > year ? new Date(year, 11, 31) : until;
  let count = 0;
  for (
    let day = new Date(year, 0, 1);
    day <= end;
    day.setDate(day.getDate() + 1)
  ) {
    const weekday = day.getDay();
    if (weekday !== 0 && weekday !== 6) count += 1;
  }
  return count;
}
