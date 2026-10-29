import { t } from "@renderer/lib/i18n";

/**
 * Copy for the gateway's MCP connector OAuth error codes
 * (collabute://open?integration=mcp_<provider>&status=error&error=<code>)
 * and for main's claim step (claimMcpConnector). Unknown codes get the
 * generic message.
 */
export function describeMcpConnectorError(
  providerName: string,
  errorCode: string | null | undefined
): string {
  switch (errorCode) {
    case "access_denied":
    case "consent_denied":
      return t("{provider} authorization was cancelled.", {
        provider: providerName,
      });
    case "expired_or_invalid_state":
    case "missing_code":
    case "missing_params":
      return t(
        "The {provider} sign-in expired or was interrupted. Please try again.",
        { provider: providerName }
      );
    case "claim_signed_out":
      return t("Sign in again, then connect {provider}.", {
        provider: providerName,
      });
    case "claim_wrong_account":
      return t(
        "This {provider} connection wasn't started from this account. Try connecting again.",
        { provider: providerName }
      );
    case "claim_expired":
    case "missing_claim":
      return t(
        "This {provider} sign-in link expired or was already used. Try connecting again.",
        { provider: providerName }
      );
    case "claim_failed":
      return t(
        "Couldn't finish connecting {provider}. Check your connection and try again.",
        { provider: providerName }
      );
    case "oauth_exchange_failed":
      return t(
        "{provider} didn't finish connecting. Please try again in a moment.",
        { provider: providerName }
      );
    default:
      return t("{provider} could not be connected. Please try again.", {
        provider: providerName,
      });
  }
}
