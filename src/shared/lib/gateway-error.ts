import type { ObveeBalance } from "../types";

/**
 * The machine-readable part of a gateway error body:
 * `{ code, message, requiredTier?, obvee? }`.
 *
 * Electron only carries an Error's message across `ipcMain.handle`, so the
 * main process appends these details to the message as a tagged JSON tail
 * (see encodeGatewayErrorMessage) and the renderer reads them back with
 * decodeGatewayErrorMessage. Keeps the code next to the human message so
 * paywall routing doesn't have to match gateway copy.
 */
export interface GatewayErrorInfo {
  code: string;
  status?: number;
  requiredTier?: string;
  obvee?: ObveeBalance;
}

const TAG_OPEN = "[[collabute-error:";
const TAG_CLOSE = "]]";
const TAG_PATTERN = /\s*\[\[collabute-error:(\{.*\})\]\]\s*$/s;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readSeconds(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.floor(value))
    : 0;
}

function readObvee(value: unknown): ObveeBalance | undefined {
  const record = asRecord(value);
  if (!record) return undefined;
  return {
    includedLeftSeconds: readSeconds(record.includedLeftSeconds),
    creditSeconds: readSeconds(record.creditSeconds),
  };
}

/**
 * Reads `{ code, requiredTier?, obvee? }` from a gateway JSON error body.
 * Accepts the flat shape and the nested `{ error: { code } }` and
 * `{ details: { requiredTier } }` shapes older endpoints use.
 */
export function readGatewayErrorInfo(
  payload: unknown,
  status?: number
): GatewayErrorInfo | null {
  const record = asRecord(payload);
  if (!record) return null;
  const nested = asRecord(record.error);
  const details = asRecord(record.details) ?? asRecord(nested?.details);
  const code =
    typeof record.code === "string"
      ? record.code
      : typeof nested?.code === "string"
        ? nested.code
        : null;
  if (!code) return null;

  const requiredTier =
    typeof record.requiredTier === "string"
      ? record.requiredTier
      : typeof details?.requiredTier === "string"
        ? details.requiredTier
        : undefined;
  const obvee = readObvee(record.obvee ?? details?.obvee);

  return {
    code,
    ...(typeof status === "number" ? { status } : {}),
    ...(requiredTier ? { requiredTier } : {}),
    ...(obvee ? { obvee } : {}),
  };
}

/** The human message from a gateway JSON error body, if it has one. */
export function readGatewayErrorMessage(payload: unknown): string | null {
  const record = asRecord(payload);
  if (!record) return null;
  if (typeof record.message === "string" && record.message.trim()) {
    return record.message.trim();
  }
  const nested = asRecord(record.error);
  if (typeof nested?.message === "string" && nested.message.trim()) {
    return nested.message.trim();
  }
  return null;
}

/** An Error that carries the gateway's code to the renderer. */
export class GatewayRequestError extends Error {
  readonly gateway: GatewayErrorInfo;

  constructor(message: string, gateway: GatewayErrorInfo) {
    super(message);
    this.name = "GatewayRequestError";
    this.gateway = gateway;
  }
}

/** Gateway details an error carries, from GatewayRequestError or a `gateway` field. */
export function getAttachedGatewayErrorInfo(
  error: unknown
): GatewayErrorInfo | null {
  if (error instanceof GatewayRequestError) return error.gateway;
  const record = asRecord(error);
  const gateway = asRecord(record?.gateway);
  return gateway && typeof gateway.code === "string"
    ? (gateway as unknown as GatewayErrorInfo)
    : null;
}

export function encodeGatewayErrorMessage(
  message: string,
  info: GatewayErrorInfo
): string {
  if (TAG_PATTERN.test(message)) return message;
  return `${message} ${TAG_OPEN}${JSON.stringify(info)}${TAG_CLOSE}`;
}

export function decodeGatewayErrorMessage(raw: string): {
  message: string;
  info: GatewayErrorInfo | null;
} {
  const match = TAG_PATTERN.exec(raw);
  if (!match) return { message: raw, info: null };
  const message = raw.slice(0, match.index);
  try {
    const parsed: unknown = JSON.parse(match[1] ?? "");
    const status = asRecord(parsed)?.status;
    return {
      message,
      info: readGatewayErrorInfo(
        parsed,
        typeof status === "number" ? status : undefined
      ),
    };
  } catch {
    return { message, info: null };
  }
}
