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
 * - `success`: not sent by the gateway for connectors any more. Anyone can
 *   craft this link, so it only asks the renderer to re-check the connector
 *   list; it never marks a connector connected by itself.
 * - `error`: the flow failed with an allow-listed error code.
 */
export type McpConnectorOAuthCompletion =
  | { provider: string; status: "pending"; claim: string }
  | { provider: string; status: "success" }
  | { provider: string; status: "error"; errorCode: string };

const MCP_INTEGRATION_PREFIX = "mcp_";
const MCP_PROVIDER_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const MCP_ERROR_CODE = /^[a-z0-9_]{1,64}$/;
/** The gateway's claim code: 16–512 URL-safe characters. */
const MCP_CLAIM = /^[A-Za-z0-9_-]{16,512}$/;

/** Returns the claim code, or null when it doesn't match the gateway's format. */
export function normalizeMcpConnectorClaim(claim: unknown): string | null {
  return typeof claim === "string" && MCP_CLAIM.test(claim) ? claim : null;
}

/**
 * Reads collabute://open?integration=mcp_<provider>&status=pending&claim=<code>
 * (or status=error&error=<code>; a bare status=success is passed on unverified).
 * Returns null for any other link. A pending link without a well-formed claim
 * becomes the "missing_claim" error. The renderer turns error codes into copy.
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

/**
 * Deep-link params safe to log. Everything else (claim, code, state, token,
 * exchange_code, pendingId, session ids, ...) is masked, including params a
 * future link adds.
 */
const LOGGABLE_DEEP_LINK_PARAMS = new Set([
  "integration",
  "status",
  "error",
  "provider",
]);

/** The deep link for logs: scheme, route and allow-listed params; other values masked. */
export function redactDeepLinkForLog(url: string): string {
  try {
    const parsed = new URL(url);
    const params = [...parsed.searchParams.keys()].map((name) => {
      const value = LOGGABLE_DEEP_LINK_PARAMS.has(name)
        ? (parsed.searchParams.get(name) ?? "")
        : "[redacted]";
      return `${encodeURIComponent(name)}=${
        value === "[redacted]" ? value : encodeURIComponent(value)
      }`;
    });
    const base = `${parsed.protocol}//${parsed.host}${parsed.pathname}`;
    return params.length > 0 ? `${base}?${params.join("&")}` : base;
  } catch {
    return "[unparseable deep link]";
  }
}
