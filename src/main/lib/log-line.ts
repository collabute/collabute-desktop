import { formatWithOptions } from "node:util";

const INSPECT = {
  colors: false,
  // Deep enough for errors with a cause; shallow enough that an object graph
  // (a socket, a request) can't turn one line into kilobytes.
  depth: 4,
  // One log line per call where it fits; long values still wrap.
  breakLength: 160,
} as const;

// Errors and objects now print in full, so a credential that rides along
// (an Authorization header, a token in a message) must not reach the file.
const BEARER = /\b(Bearer)[ \t]+[A-Za-z0-9._~+/-]{8,}=*/g;
const JWT = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;

function redact(line: string): string {
  return line.replace(BEARER, "$1 [redacted]").replace(JWT, "[redacted-jwt]");
}

/**
 * Formats console arguments for main.log the way the console shows them:
 * printf-style placeholders (`%s`, `%d`, `%o`) are filled, and errors keep
 * their name, message, stack and cause. JSON.stringify wrote every Error as
 * `{}` (its message and stack aren't enumerable) and threw on circular
 * objects, which took the log line with it.
 */
export function formatLogArgs(args: readonly unknown[]): string {
  try {
    return redact(formatWithOptions(INSPECT, ...args));
  } catch {
    // A getter or proxy that throws while being inspected: never lose the line.
    return redact(args.map(printable).join(" "));
  }
}

function printable(arg: unknown): string {
  try {
    return typeof arg === "string" ? arg : String(arg);
  } catch {
    return "[unprintable]";
  }
}

/**
 * A short form of a value for a log field: an error or event's message, a
 * string as is. For fields that can hold whole objects (Socket.IO puts the
 * WebSocket's error event, which reaches the socket and its HTTP request, in
 * `connect_error.description`).
 */
export function briefForLog(value: unknown): string | number | boolean | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (typeof value === "object") {
    const { message, status, statusCode, code } = value as Record<string, unknown>;
    const parts = [message, status ?? statusCode, code].filter(
      (part) => typeof part === "string" || typeof part === "number"
    );
    if (parts.length > 0) return parts.join(" ");
    return Object.prototype.toString.call(value);
  }
  return typeof value;
}
