const REMOTE_METHOD_PREFIX =
  /^Error invoking remote method '[^']*':\s*(?:Error:\s*)?/;

const SAFE_BILLING_MESSAGE =
  /^(Only organization admins.*can manage billing\.|No billing customer found\. Subscribe first\.)$/;

/**
 * Extract the human-readable message from an IPC rejection. Main-process
 * handlers that throw reach the renderer wrapped as
 * "Error invoking remote method '<channel>': Error: <message>".
 */
export function cleanIpcErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) return "Something went wrong";
  const cleaned = error.message.replace(REMOTE_METHOD_PREFIX, "").trim();
  return cleaned || "Something went wrong";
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
  if (SAFE_BILLING_MESSAGE.test(cleaned)) return cleaned;
  return fallback;
}
