export type DesktopOAuthProvider = "slack";

export interface IntegrationOAuthCompletion {
  provider: DesktopOAuthProvider;
  success: boolean;
  error: string | undefined;
}

const ERROR_COPY: Record<DesktopOAuthProvider, Record<string, string>> = {
  slack: {
    workspace_already_connected:
      "This Slack workspace is already connected to another Collabute workspace. Disconnect it there, then try again.",
    access_denied: "Slack authorization was cancelled.",
    oauth_failed: "Slack could not be connected. Please try again.",
  },
};

export function parseIntegrationOAuthCompletion(
  url: URL
): IntegrationOAuthCompletion | null {
  const integration = url.searchParams.get("integration");
  if (integration !== "slack") return null;

  const status = url.searchParams.get("status");
  const success = status === "success" || status === "connected";
  const errorCode = url.searchParams.get("error") ?? "oauth_failed";

  return {
    provider: integration,
    success,
    error: success
      ? undefined
      : (ERROR_COPY[integration][errorCode] ??
        ERROR_COPY[integration].oauth_failed),
  };
}

/**
 * The gateway's MCP connector completion link, read by
 * parseMcpConnectorOAuthCompletion:
 * - `pending`: the browser flow finished and the desktop must claim it with
 *   POST /api/mcp-connectors/:provider/claim before it becomes active. The
 *   one-time claim code is a secret; never log it.
 * - `success`: already active (kept for gateway paths without a claim step).
 * - `error`: the flow failed with an allow-listed error code.
 */
export type McpConnectorOAuthCompletion =
  | { provider: string; status: "pending"; claim: string }
  | { provider: string; status: "success" }
  | { provider: string; status: "error"; errorCode: string };

const MCP_INTEGRATION_PREFIX = "mcp_";
const MCP_PROVIDER_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const MCP_ERROR_CODE = /^[a-z0-9_]{1,64}$/;
/** Longest claim code accepted from a deep link; anything longer is not ours. */
export const MCP_CLAIM_MAX_LENGTH = 512;

/** Returns the trimmed claim code, or null when it is missing, empty or oversized. */
export function normalizeMcpConnectorClaim(claim: unknown): string | null {
  if (typeof claim !== "string") return null;
  const trimmed = claim.trim();
  if (!trimmed || trimmed.length > MCP_CLAIM_MAX_LENGTH) return null;
  return trimmed;
}

/**
 * Reads collabute://open?integration=mcp_<provider>&status=pending&claim=<code>
 * (or status=success, or status=error&error=<code>). Returns null for any
 * other link. A pending link without a usable claim becomes the
 * "missing_claim" error. The renderer turns error codes into copy.
 */
export function parseMcpConnectorOAuthCompletion(
  url: URL
): McpConnectorOAuthCompletion | null {
  const integration = url.searchParams.get("integration");
  if (!integration?.startsWith(MCP_INTEGRATION_PREFIX)) return null;

  const provider = integration.slice(MCP_INTEGRATION_PREFIX.length);
  if (!MCP_PROVIDER_ID.test(provider)) return null;

  const status = url.searchParams.get("status");
  if (status === "success") return { provider, status: "success" };

  if (status === "pending") {
    const claim = normalizeMcpConnectorClaim(url.searchParams.get("claim"));
    return claim
      ? { provider, status: "pending", claim }
      : { provider, status: "error", errorCode: "missing_claim" };
  }

  const errorCode = url.searchParams.get("error");
  return {
    provider,
    status: "error",
    errorCode:
      errorCode && MCP_ERROR_CODE.test(errorCode) ? errorCode : "oauth_failed",
  };
}

const SENSITIVE_DEEP_LINK_PARAMS = ["claim", "code", "token"];

/** The deep link with one-time secrets (claim codes, auth codes) masked, for logs. */
export function redactDeepLinkForLog(url: string): string {
  try {
    const parsed = new URL(url);
    let redacted = false;
    for (const name of SENSITIVE_DEEP_LINK_PARAMS) {
      if (parsed.searchParams.has(name)) {
        parsed.searchParams.set(name, "[redacted]");
        redacted = true;
      }
    }
    return redacted ? parsed.toString() : url;
  } catch {
    return "[unparseable deep link]";
  }
}
