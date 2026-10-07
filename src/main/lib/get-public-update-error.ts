import type { UpdateError, UpdateErrorCode } from "../../shared/types";

const UPDATE_ERROR_MESSAGES: Record<UpdateErrorCode, string> = {
  configuration: "Updates are temporarily unavailable.",
  integrity: "The update could not be verified. Please try again later.",
  network: "Could not connect to the update service. Check your connection and try again.",
  "recording-active": "Finish your recording before restarting to update.",
  timeout: "The update check timed out. Check your connection and try again.",
  unknown: "Could not complete the update. Please try again later.",
};

const ERROR_PATTERNS: ReadonlyArray<{
  code: UpdateErrorCode;
  pattern: RegExp;
}> = [
  {
    code: "integrity",
    pattern: /\b(?:checksum|sha-?512|integrity|hash mismatch)\b/i,
  },
  {
    code: "timeout",
    pattern: /\b(?:timed? ?out|etimedout|err_connection_timed_out)\b/i,
  },
  {
    code: "network",
    pattern:
      /\b(?:econn(?:refused|reset|aborted)|enotfound|eai_again|err_(?:internet_disconnected|network_changed|name_not_resolved)|net::|network error)\b/i,
  },
  {
    code: "configuration",
    pattern:
      /\b(?:update (?:url|feed).*(?:not configured|invalid)|no published versions|provider is not configured)\b/i,
  },
];

function readErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : "";
}

export function createPublicUpdateError(code: UpdateErrorCode): UpdateError {
  return { code, message: UPDATE_ERROR_MESSAGES[code] };
}

export function getPublicUpdateError(error: unknown): UpdateError {
  const message = readErrorMessage(error);
  const code =
    ERROR_PATTERNS.find(({ pattern }) => pattern.test(message))?.code ??
    "unknown";

  return createPublicUpdateError(code);
}
