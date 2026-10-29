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

export interface McpConnectorOAuthCompletion {
  /** Connector id from the gateway, e.g. "linear". */
  provider: string;
  success: boolean;
  /** Gateway error code (an allow-listed value such as "access_denied"); null on success. */
  errorCode: string | null;
}

const MCP_INTEGRATION_PREFIX = "mcp_";
const MCP_PROVIDER_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const MCP_ERROR_CODE = /^[a-z0-9_]{1,64}$/;

/**
 * Reads the gateway's MCP connector completion link:
 * collabute://open?integration=mcp_<provider>&status=success|error[&error=<code>].
 * Returns null for any other link. The renderer turns the code into copy.
 */
export function parseMcpConnectorOAuthCompletion(
  url: URL
): McpConnectorOAuthCompletion | null {
  const integration = url.searchParams.get("integration");
  if (!integration?.startsWith(MCP_INTEGRATION_PREFIX)) return null;

  const provider = integration.slice(MCP_INTEGRATION_PREFIX.length);
  if (!MCP_PROVIDER_ID.test(provider)) return null;

  const success = url.searchParams.get("status") === "success";
  if (success) return { provider, success, errorCode: null };

  const errorCode = url.searchParams.get("error");
  return {
    provider,
    success,
    errorCode:
      errorCode && MCP_ERROR_CODE.test(errorCode) ? errorCode : "oauth_failed",
  };
}
