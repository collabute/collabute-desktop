/**
 * Turns console arguments into the text written to main.log.
 *
 * JSON.stringify writes every Error as `{}` (its name, message and stack are
 * not enumerable) and throws on circular objects and BigInts, so this:
 * - writes an Error as its name, message and stack, and its `code`, `cause`,
 *   `status`, `gateway.code` and AggregateError `errors` when it has them,
 *   never its other properties (an HTTP error can carry request headers);
 * - keeps Errors nested inside objects and arrays the same way;
 * - writes a repeated reference as "[Circular]" and never throws;
 * - masks bearer tokens and token-like query parameters in the result.
 */

const MAX_CAUSE_DEPTH = 3;

/** An API error's safe fields: what failed, never headers or bodies. */
function errorStatus(error: Error): Record<string, string | number> {
  const { status, statusCode, gateway } = error as {
    status?: unknown;
    statusCode?: unknown;
    gateway?: { code?: unknown } | null;
  };
  const out: Record<string, string | number> = {};
  if (typeof status === "number") out.status = status;
  if (typeof statusCode === "number") out.statusCode = statusCode;
  if (typeof gateway?.code === "string") out.gatewayCode = gateway.code;
  return out;
}

function aggregatedErrors(error: Error): unknown[] {
  const { errors } = error as { errors?: unknown };
  return Array.isArray(errors) ? errors : [];
}

function errorText(error: Error, depth = 0): string {
  const name = error.name || "Error";
  const head = error.message ? `${name}: ${error.message}` : name;
  // A stack starts with "Name: message" already; don't print that twice.
  const stack = typeof error.stack === "string" ? error.stack : "";
  let text = stack.includes(head) ? stack : stack ? `${head}\n${stack}` : head;
  const code = (error as { code?: unknown }).code;
  if (typeof code === "string" || typeof code === "number") {
    text += `\n  code: ${code}`;
  }
  for (const [key, value] of Object.entries(errorStatus(error))) {
    text += `\n  ${key}: ${value}`;
  }
  if (depth < MAX_CAUSE_DEPTH) {
    for (const inner of aggregatedErrors(error)) {
      text += `\n  error: ${
        inner instanceof Error ? errorText(inner, depth + 1) : formatLogArg(inner)
      }`;
    }
  }
  const cause = (error as { cause?: unknown }).cause;
  if (cause !== undefined && depth < MAX_CAUSE_DEPTH) {
    const causeText =
      cause instanceof Error
        ? errorText(cause, depth + 1)
        : formatLogArg(cause);
    text += `\n  cause: ${causeText}`;
  }
  return text;
}

const MAX_DEPTH = 10;

/**
 * A JSON-safe copy of `value`: Errors as plain objects, cycles as
 * "[Circular]". Only the objects on the current path count, so the same
 * object in two sibling places is written twice, not marked circular.
 */
function toLoggable(
  value: unknown,
  ancestors: object[],
  depth: number
): unknown {
  if (typeof value === "bigint") return `${value.toString()}n`;
  if (typeof value === "symbol") return value.toString();
  if (typeof value === "function") {
    return `[Function ${value.name || "anonymous"}]`;
  }
  if (value === null || typeof value !== "object") return value;
  if (ancestors.includes(value)) return "[Circular]";
  if (depth >= MAX_DEPTH) return Array.isArray(value) ? "[Array]" : "[Object]";
  ancestors.push(value);
  try {
    if (value instanceof Error) {
      const out: Record<string, unknown> = {
        name: value.name || "Error",
        message: value.message,
      };
      if (value.stack) out.stack = value.stack;
      const code = (value as { code?: unknown }).code;
      if (typeof code === "string" || typeof code === "number") {
        out.code = code;
      }
      Object.assign(out, errorStatus(value));
      const inner = aggregatedErrors(value);
      if (inner.length > 0) {
        out.errors = toLoggable(inner, ancestors, depth + 1);
      }
      const cause = (value as { cause?: unknown }).cause;
      if (cause !== undefined) {
        out.cause = toLoggable(cause, ancestors, depth + 1);
      }
      return out;
    }
    if (Array.isArray(value)) {
      return value.map((item) => toLoggable(item, ancestors, depth + 1));
    }
    const withToJson = value as { toJSON?: () => unknown };
    if (typeof withToJson.toJSON === "function") {
      return toLoggable(withToJson.toJSON(), ancestors, depth + 1);
    }
    if (value instanceof Map) {
      return toLoggable(Object.fromEntries(value), ancestors, depth + 1);
    }
    if (value instanceof Set) {
      return toLoggable([...value], ancestors, depth + 1);
    }
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (item === undefined) continue;
      out[key] = toLoggable(item, ancestors, depth + 1);
    }
    return out;
  } finally {
    ancestors.pop();
  }
}

function safeJson(value: unknown): string {
  return JSON.stringify(toLoggable(value, [], 0), null, 2) ?? String(value);
}

export function formatLogArg(arg: unknown): string {
  if (typeof arg === "string") return arg;
  if (arg instanceof Error) return errorText(arg);
  if (arg === undefined) return "undefined";
  if (typeof arg === "bigint") return `${arg.toString()}n`;
  if (typeof arg === "symbol" || typeof arg === "function") {
    return String(arg);
  }
  try {
    return safeJson(arg);
  } catch {
    try {
      return String(arg);
    } catch {
      return "[unprintable]";
    }
  }
}

const SECRET_PATTERNS: ReadonlyArray<[RegExp, string]> = [
  [/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, "$1[redacted]"],
  [
    /([?&#](?:access_token|refresh_token|id_token|token|api_key|apikey|key|sig|signature|code)=)[^&#\s"']+/gi,
    "$1[redacted]",
  ],
];

export function redactSecrets(text: string): string {
  return SECRET_PATTERNS.reduce(
    (result, [pattern, replacement]) => result.replace(pattern, replacement),
    text
  );
}

/** The text of one log line, without timestamp or level. */
export function formatLogArgs(args: readonly unknown[]): string {
  return redactSecrets(args.map(formatLogArg).join(" "));
}
