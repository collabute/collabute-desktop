import {
  CALDAV_PRESETS,
  type CaldavCalendarChange,
  type CaldavConnectInput,
  type CaldavError,
  type CaldavErrorCode,
  type CaldavPreset,
} from "../../shared/types";

/**
 * Input checks for CalDAV IPC calls. The renderer validates too, but the main
 * process is the boundary before anything reaches the gateway, so every call
 * is re-checked here. Messages never echo the password.
 */

export const CALDAV_LIMITS = {
  username: 320,
  password: 256,
  serverUrl: 2048,
  accountId: 128,
  calendarId: 512,
  calendarChanges: 200,
} as const;

const GATEWAY_ERROR_CODES = new Set<CaldavErrorCode>([
  "invalid_credentials",
  "server_not_found",
  "not_caldav",
  "needs_server_url",
  "rate_limited",
  "unknown",
]);

export type Validated<T> =
  | { ok: true; value: T }
  | { ok: false; error: CaldavError };

function invalid(message: string): { ok: false; error: CaldavError } {
  return { ok: false, error: { code: "invalid_input", message } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

export function isCaldavPreset(value: unknown): value is CaldavPreset {
  return (
    typeof value === "string" &&
    (CALDAV_PRESETS as readonly string[]).includes(value)
  );
}

/** Accepts https URLs, and http only for a loopback/self-hosted dev server. */
export function normalizeCaldavServerUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  if (!parsed.hostname || parsed.username || parsed.password) return null;
  return parsed.toString();
}

export function validateCaldavPassword(value: unknown): Validated<string> {
  if (typeof value !== "string") return invalid("Enter a password.");
  const password = value.trim();
  if (!password) return invalid("Enter a password.");
  if (password.length > CALDAV_LIMITS.password) {
    return invalid("That password is too long.");
  }
  if (hasControlCharacters(password)) {
    return invalid("That password has characters that can't be used.");
  }
  return { ok: true, value: password };
}

export function validateCaldavAccountId(value: unknown): Validated<string> {
  if (typeof value !== "string") return invalid("Unknown account.");
  const id = value.trim();
  if (
    !id ||
    id.length > CALDAV_LIMITS.accountId ||
    !/^[A-Za-z0-9_-]+$/.test(id)
  ) {
    return invalid("Unknown account.");
  }
  return { ok: true, value: id };
}

export function validateCaldavConnectInput(
  value: unknown
): Validated<CaldavConnectInput> {
  if (!isRecord(value)) return invalid("Missing account details.");
  if (!isCaldavPreset(value.preset)) {
    return invalid("Unknown calendar provider.");
  }

  if (typeof value.username !== "string" || !value.username.trim()) {
    return invalid("Enter your email or username.");
  }
  const username = value.username.trim();
  if (username.length > CALDAV_LIMITS.username) {
    return invalid("That email or username is too long.");
  }
  if (hasControlCharacters(username)) {
    return invalid("That email or username has characters that can't be used.");
  }

  const password = validateCaldavPassword(value.password);
  if (!password.ok) return password;

  const input: CaldavConnectInput = {
    preset: value.preset,
    username,
    password: password.value,
  };

  if (value.serverUrl !== undefined && value.serverUrl !== null) {
    if (typeof value.serverUrl !== "string") {
      return invalid("Enter a valid server address.");
    }
    if (value.serverUrl.trim()) {
      if (value.serverUrl.length > CALDAV_LIMITS.serverUrl) {
        return invalid("That server address is too long.");
      }
      const serverUrl = normalizeCaldavServerUrl(value.serverUrl);
      if (!serverUrl) return invalid("Enter a valid server address.");
      input.serverUrl = serverUrl;
    }
  }

  if (value.preset === "nextcloud" && !input.serverUrl) {
    return invalid("Enter your Nextcloud server address.");
  }

  return { ok: true, value: input };
}

export function validateCaldavCalendarChanges(
  value: unknown
): Validated<CaldavCalendarChange[]> {
  if (!Array.isArray(value) || value.length === 0) {
    return invalid("No calendar changes to save.");
  }
  if (value.length > CALDAV_LIMITS.calendarChanges) {
    return invalid("Too many calendar changes at once.");
  }

  const changes: CaldavCalendarChange[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.id !== "string") {
      return invalid("Unknown calendar.");
    }
    const id = entry.id.trim();
    if (!id || id.length > CALDAV_LIMITS.calendarId) {
      return invalid("Unknown calendar.");
    }
    const change: CaldavCalendarChange = { id };
    if (entry.syncEnabled !== undefined) {
      if (typeof entry.syncEnabled !== "boolean") {
        return invalid("Invalid calendar setting.");
      }
      change.syncEnabled = entry.syncEnabled;
    }
    if (entry.isDefaultForWrites !== undefined) {
      if (typeof entry.isDefaultForWrites !== "boolean") {
        return invalid("Invalid calendar setting.");
      }
      change.isDefaultForWrites = entry.isDefaultForWrites;
    }
    if (
      change.syncEnabled === undefined &&
      change.isDefaultForWrites === undefined
    ) {
      continue;
    }
    changes.push(change);
  }

  if (changes.length === 0) return invalid("No calendar changes to save.");
  if (changes.filter((change) => change.isDefaultForWrites).length > 1) {
    return invalid("Pick one calendar for new events.");
  }
  return { ok: true, value: changes };
}

/**
 * Reads the gateway error body `{ error: { code, message } }`. Falls back on
 * the HTTP status so a proxy page or empty body still maps to a known code.
 */
export function parseCaldavErrorBody(
  status: number,
  body: unknown
): CaldavError {
  const source = isRecord(body)
    ? isRecord(body.error)
      ? body.error
      : body
    : null;
  const code = source?.code;
  const message =
    typeof source?.message === "string" && source.message.trim()
      ? source.message.trim()
      : null;

  if (
    typeof code === "string" &&
    GATEWAY_ERROR_CODES.has(code as CaldavErrorCode)
  ) {
    return {
      code: code as CaldavErrorCode,
      message: message ?? code,
    };
  }
  if (status === 401) {
    return {
      code: "not_authenticated",
      message: message ?? "Not authenticated",
    };
  }
  if (status === 429) {
    return { code: "rate_limited", message: message ?? "Too many attempts" };
  }
  return {
    code: "unknown",
    message: message ?? `Request failed (${status})`,
  };
}
