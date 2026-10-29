import type { LinearIntegrationStatus } from "../types";

export const DISCONNECTED_LINEAR_STATUS: LinearIntegrationStatus = {
  connected: false,
  accountLabel: null,
};

/**
 * "Is Linear connected" for the signed-in user, read from the gateway's
 * MCP connector list (GET /api/mcp-connectors → `connectors`). Connected
 * only when the `linear` entry's status is "connected"; a stored connection
 * in status "error" needs a reconnect, so it counts as disconnected.
 */
export function linearStatusFromMcpConnectors(
  connectors: unknown
): LinearIntegrationStatus {
  if (!Array.isArray(connectors)) return DISCONNECTED_LINEAR_STATUS;
  const linear = connectors.find(
    (connector): connector is Record<string, unknown> =>
      Boolean(connector) &&
      typeof connector === "object" &&
      (connector as Record<string, unknown>).provider === "linear"
  );
  if (!linear || linear.status !== "connected") {
    return DISCONNECTED_LINEAR_STATUS;
  }
  return {
    connected: true,
    accountLabel:
      typeof linear.accountLabel === "string" && linear.accountLabel.trim()
        ? linear.accountLabel
        : null,
  };
}
