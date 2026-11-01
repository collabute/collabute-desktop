import { getAppLanguage, t } from "@renderer/lib/i18n";
import {
  decodeGatewayErrorMessage,
  getAttachedGatewayErrorInfo,
  type GatewayErrorInfo,
} from "@shared/lib/gateway-error";

export type { GatewayErrorInfo } from "@shared/lib/gateway-error";

const REMOTE_METHOD_PREFIX =
  /^Error invoking remote method '[^']*':\s*(?:\w*Error:\s*)?/;

const SAFE_BILLING_MESSAGE =
  /^(Only organization admins.*can manage billing\.|No billing customer found\. Subscribe first\.)$/;

function stripRemotePrefix(message: string): string {
  return message.replace(REMOTE_METHOD_PREFIX, "").trim();
}

/**
 * Extract the human-readable message from an IPC rejection. Main-process
 * handlers that throw reach the renderer wrapped as
 * "Error invoking remote method '<channel>': Error: <message>", sometimes
 * with gateway details appended (see src/main/utils/ipc-error.ts).
 */
export function cleanIpcErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) return t("Something went wrong");
  const cleaned = decodeGatewayErrorMessage(
    stripRemotePrefix(error.message)
  ).message.trim();
  return cleaned || t("Something went wrong");
}

/**
 * The gateway's `{ code, requiredTier?, obvee? }` for an IPC rejection, when
 * the main process forwarded one. null for plain errors.
 */
export function getIpcErrorInfo(error: unknown): GatewayErrorInfo | null {
  const attached = getAttachedGatewayErrorInfo(error);
  if (attached) return attached;
  if (!(error instanceof Error)) return null;
  return decodeGatewayErrorMessage(stripRemotePrefix(error.message)).info;
}

/**
 * Billing failures from the main process include the IPC channel name and
 * the gateway's own error text. Show a product sentence instead.
 */
export function userFacingBillingError(
  error: unknown,
  fallback: string
): string {
  const cleaned = cleanIpcErrorMessage(error);
  if (SAFE_BILLING_MESSAGE.test(cleaned))
    return localizeBillingMessage(cleaned);
  return fallback;
}

/** The gateway's billing copy is English; show the app-language version. */
function localizeBillingMessage(message: string): string {
  if (getAppLanguage() === "en") return message;
  return message.startsWith("No billing customer found")
    ? t("No billing customer found. Subscribe first.")
    : t("Only organization admins can manage billing.");
}
