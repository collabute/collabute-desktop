import { useContext } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { t } from "@renderer/lib/i18n";
import { caldavKeys } from "@renderer/features/integrations/hooks/use-caldav-queries";
import type { CalendarPreviewProvider } from "@renderer/features/chat/components/types";
import type { CaldavAccount, CaldavPreset } from "@shared/types";

/** Where a CalDAV calendar lives, for the card header ("Home · iCloud"). */
export interface CaldavCalendarSource {
  /** Logo key understood by ServiceLogo / integrationLogoSrc. */
  logo: string;
  label: string;
}

const PRESET_SOURCES: Record<CaldavPreset, CaldavCalendarSource> = {
  icloud: { logo: "icloud", label: "iCloud" },
  fastmail: { logo: "fastmail", label: "Fastmail" },
  yahoo: { logo: "yahoo", label: "Yahoo" },
  zoho: { logo: "zoho", label: "Zoho" },
  nextcloud: { logo: "nextcloud", label: "Nextcloud" },
  generic: { logo: "caldav", label: "CalDAV" },
};

export const DEFAULT_CALDAV_SOURCE: CaldavCalendarSource =
  PRESET_SOURCES.generic;

/**
 * Finds the connected account that owns a calendar by its display name. With
 * several matches (two accounts both have "Home") the generic CalDAV label is
 * more honest than guessing.
 */
export function resolveCaldavCalendarSource(
  accounts: CaldavAccount[] | undefined,
  calendarName: string | undefined
): CaldavCalendarSource {
  const name = calendarName?.trim().toLowerCase();
  if (!accounts?.length) return DEFAULT_CALDAV_SOURCE;
  const owners = name
    ? accounts.filter((account) =>
        account.calendars.some(
          (calendar) => calendar.displayName?.trim().toLowerCase() === name
        )
      )
    : accounts;
  const presets = new Set(owners.map((account) => account.preset));
  if (presets.size !== 1) return DEFAULT_CALDAV_SOURCE;
  const [preset] = [...presets];
  return PRESET_SOURCES[preset] ?? DEFAULT_CALDAV_SOURCE;
}

/**
 * Reads the CalDAV accounts already in the query cache (Settings and the
 * connect flow load them). Never fetches, and works without a provider so
 * static renders fall back to "CalDAV".
 */
export function useCaldavCalendarSource(
  provider: CalendarPreviewProvider | undefined,
  calendarName: string | undefined
): CaldavCalendarSource | undefined {
  const queryClient = useContext(QueryClientContext);
  if (provider !== "caldav") return undefined;
  const accounts = queryClient?.getQueryData<CaldavAccount[]>(
    caldavKeys.accounts()
  );
  return resolveCaldavCalendarSource(accounts, calendarName);
}

export function calendarProviderLabel(
  provider: CalendarPreviewProvider | undefined
): string {
  if (provider === "google") return "Google Calendar";
  if (provider === "caldav") return "CalDAV Calendar";
  return "Outlook Calendar";
}

export function calendarIntegrationType(
  provider: CalendarPreviewProvider | undefined
): "google_calendar" | "outlook_calendar" | "caldav_calendar" {
  if (provider === "google") return "google_calendar";
  if (provider === "caldav") return "caldav_calendar";
  return "outlook_calendar";
}

/** Header target for a CalDAV event: "Adds to Home · iCloud". */
export function caldavTarget(
  action: "create" | "update" | "delete" | undefined,
  calendarName: string | undefined,
  source: CaldavCalendarSource
): string {
  const calendar = calendarName?.trim();
  if (!calendar) return source.label;
  return action === "create" || !action
    ? t("Adds to {calendar} · {source}", { calendar, source: source.label })
    : t("{calendar} · {source}", { calendar, source: source.label });
}
