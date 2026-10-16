import { t } from "@renderer/lib/i18n";
import type {
  CaldavAccount,
  CaldavCalendar,
  CaldavCalendarChange,
  CaldavError,
  CaldavPreset,
} from "@shared/types";
import { caldavPresetCopy } from "./caldav-presets";

/** Matches the main-process caps so the form fails before IPC does. */
export const CALDAV_FIELD_LIMITS = {
  username: 320,
  password: 256,
  serverUrl: 2048,
} as const;

/**
 * Clean up a pasted app password without changing what the provider issued.
 * iCloud passwords are 16 characters in four groups; we accept them with
 * spaces, dashes, or nothing and send Apple's dashed form. Yahoo, Zoho, and
 * Fastmail show theirs in space-separated groups, which they accept without
 * the spaces. Generic CalDAV passwords are only trimmed: spaces may be real.
 */
export function normalizeAppPassword(
  preset: CaldavPreset,
  raw: string
): string {
  const trimmed = raw.trim();
  if (!trimmed || preset === "generic") return trimmed;

  if (preset === "icloud") {
    const compact = trimmed.replace(/[\s-]+/g, "");
    if (/^[A-Za-z0-9]{16}$/.test(compact)) {
      return [0, 4, 8, 12]
        .map((start) => compact.slice(start, start + 4))
        .join("-");
    }
    // Not app-password shaped: send it as typed so Apple's answer (and our
    // "use an app-specific password" hint) is about what the user entered.
    return trimmed;
  }

  if (preset === "nextcloud") {
    return trimmed.replace(/\s+/g, "");
  }

  if (/^[A-Za-z0-9]+(?:\s+[A-Za-z0-9]+)+$/.test(trimmed)) {
    return trimmed.replace(/\s+/g, "");
  }
  return trimmed;
}

/** True for `abcd-efgh-ijkl-mnop`, with or without separators. */
export function looksLikeAppleAppPassword(raw: string): boolean {
  return /^[A-Za-z0-9]{16}$/.test(raw.trim().replace(/[\s-]+/g, ""));
}

export type CaldavErrorField = "username" | "password" | "server" | "form";

export interface CaldavFieldError {
  field: CaldavErrorField;
  message: string;
  /** Show a retry affordance next to the message. */
  retryable: boolean;
}

/** Human copy for a connect / reauth failure, placed under the right field. */
export function caldavErrorMessage(
  preset: CaldavPreset,
  error: Pick<CaldavError, "code">,
  options: { serverFieldVisible?: boolean } = {}
): CaldavFieldError {
  const copy = caldavPresetCopy(preset);
  const serverField = options.serverFieldVisible ?? false;

  switch (error.code) {
    case "invalid_credentials":
      return {
        field: "password",
        message: copy.invalidCredentials,
        retryable: false,
      };
    case "needs_server_url":
      return {
        field: "server",
        message: t(
          "We couldn't find your calendar server on our own. Add its address below and we'll try again."
        ),
        retryable: false,
      };
    case "server_not_found":
      return serverField || preset === "generic"
        ? {
            field: "server",
            message: t(
              "We couldn't reach that server. Check the address and try again."
            ),
            retryable: false,
          }
        : {
            field: "form",
            message: t(
              "We couldn't reach {provider} right now. Try again in a minute.",
              { provider: copy.provider }
            ),
            retryable: true,
          };
    case "not_caldav":
      return {
        field: serverField || preset === "generic" ? "server" : "form",
        message: t(
          "That address doesn't look like a CalDAV server. Check your provider's help for its CalDAV address."
        ),
        retryable: false,
      };
    case "rate_limited":
      return {
        field: "form",
        message: t(
          "{provider} is asking us to slow down. Wait a minute, then try again.",
          { provider: copy.provider }
        ),
        retryable: true,
      };
    case "offline":
      return {
        field: "form",
        message: t("You're offline. Reconnect to the internet and try again."),
        retryable: true,
      };
    case "not_authenticated":
      return {
        field: "form",
        message: t("Your Collabute session ended. Sign in again, then retry."),
        retryable: false,
      };
    case "invalid_input":
      return {
        field: "form",
        message: t("Check the details above and try again."),
        retryable: false,
      };
    case "unknown":
    default:
      return {
        field: "form",
        message: t(
          "Something went wrong while connecting your calendar. Try again."
        ),
        retryable: true,
      };
  }
}

/** Server errors that mean "ask for the address" on the generic flow. */
export function shouldRevealServerUrl(code: CaldavError["code"]): boolean {
  return (
    code === "needs_server_url" ||
    code === "server_not_found" ||
    code === "not_caldav"
  );
}

export interface CaldavFormValues {
  username: string;
  password: string;
  serverUrl: string;
}

/** Client-side checks; returns the first problem or null. */
export function validateCaldavForm(
  preset: CaldavPreset,
  values: CaldavFormValues,
  options: { serverFieldVisible: boolean }
): CaldavFieldError | null {
  const copy = caldavPresetCopy(preset);
  const username = values.username.trim();
  if (!username) {
    return {
      field: "username",
      message:
        copy.usernameType === "email"
          ? t("Enter the email you use with {provider}.", {
              provider: copy.provider,
            })
          : t("Enter your username."),
      retryable: false,
    };
  }
  if (username.length > CALDAV_FIELD_LIMITS.username) {
    return {
      field: "username",
      message: t("That's longer than any account name we can use."),
      retryable: false,
    };
  }
  if (
    options.serverFieldVisible &&
    (copy.serverUrl === "required" || values.serverUrl.trim())
  ) {
    const server = values.serverUrl.trim();
    if (!server || !isPlausibleServerUrl(server)) {
      return {
        field: "server",
        message: t("Enter a server address like https://cloud.example.com."),
        retryable: false,
      };
    }
  }
  const password = normalizeAppPassword(preset, values.password);
  if (!password) {
    return {
      field: "password",
      message: t("Paste the password to connect."),
      retryable: false,
    };
  }
  if (password.length > CALDAV_FIELD_LIMITS.password) {
    return {
      field: "password",
      message: t("That password is longer than we can accept."),
      retryable: false,
    };
  }
  return null;
}

export function isPlausibleServerUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > CALDAV_FIELD_LIMITS.serverUrl) return false;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      Boolean(url.hostname)
    );
  } catch {
    return false;
  }
}

/** Only hex colors from the server reach a style attribute. */
export function safeCalendarColor(color: string | null): string | null {
  if (!color) return null;
  const trimmed = color.trim();
  return /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(trimmed)
    ? trimmed
    : null;
}

export interface CalendarDraft {
  syncEnabled: Record<string, boolean>;
  defaultForWrites: string | null;
}

export function writableCalendars(
  calendars: CaldavCalendar[],
  draft: CalendarDraft
): CaldavCalendar[] {
  return calendars.filter(
    (calendar) => !calendar.readOnly && draft.syncEnabled[calendar.id]
  );
}

/**
 * Starting selection for the picker. A fresh account with no write target
 * picks the first writable calendar, so "New events go to" is never blank.
 */
export function initialCalendarDraft(calendars: CaldavCalendar[]): CalendarDraft {
  const syncEnabled = Object.fromEntries(
    calendars.map((calendar) => [calendar.id, calendar.syncEnabled])
  );
  const draft: CalendarDraft = {
    syncEnabled,
    defaultForWrites:
      calendars.find((calendar) => calendar.isDefaultForWrites)?.id ?? null,
  };
  return withValidDefault(calendars, draft);
}

/** Keeps the write target on an enabled, writable calendar. */
export function withValidDefault(
  calendars: CaldavCalendar[],
  draft: CalendarDraft
): CalendarDraft {
  const writable = writableCalendars(calendars, draft);
  if (writable.some((calendar) => calendar.id === draft.defaultForWrites)) {
    return draft;
  }
  return { ...draft, defaultForWrites: writable[0]?.id ?? null };
}

/** Only fields that differ from what the server returned. */
export function computeCalendarChanges(
  calendars: CaldavCalendar[],
  draft: CalendarDraft
): CaldavCalendarChange[] {
  const changes: CaldavCalendarChange[] = [];
  for (const calendar of calendars) {
    const change: CaldavCalendarChange = { id: calendar.id };
    const syncEnabled = draft.syncEnabled[calendar.id] ?? calendar.syncEnabled;
    if (syncEnabled !== calendar.syncEnabled) change.syncEnabled = syncEnabled;
    const isDefault = draft.defaultForWrites === calendar.id;
    if (isDefault !== calendar.isDefaultForWrites) {
      change.isDefaultForWrites = isDefault;
    }
    if (
      change.syncEnabled !== undefined ||
      change.isDefaultForWrites !== undefined
    ) {
      changes.push(change);
    }
  }
  return changes;
}

export function caldavAccountLabel(account: CaldavAccount): string {
  return (
    account.email?.trim() ||
    account.displayName?.trim() ||
    account.username.trim()
  );
}

export function syncingCalendarCount(account: CaldavAccount): number {
  return account.calendars.filter((calendar) => calendar.syncEnabled).length;
}
