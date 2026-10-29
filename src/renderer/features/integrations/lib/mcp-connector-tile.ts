import { t } from "@renderer/lib/i18n";
import type { McpConnectorStatus } from "@shared/types";
import type { IntegrationTileStatus } from "@renderer/features/integrations/components/types";

const CONNECTOR_LOGOS: Record<string, string> = {
  linear: "/linear-icon.png",
  slack: "/slack-logo.png",
};

/** Brand mark for a connector; unknown providers get the Collabute mark. */
export function mcpConnectorLogo(provider: string): string {
  return CONNECTOR_LOGOS[provider] ?? "/logo.png";
}

/**
 * Card state for a connector. `status: "error"` means the gateway still has
 * the connection but it stopped working (revoked, expired), so it needs a
 * reconnect rather than a fresh connect.
 */
export function mcpConnectorTileStatus(
  connector: McpConnectorStatus,
  pending: { connecting: boolean; disconnecting: boolean }
): IntegrationTileStatus {
  if (pending.connecting || pending.disconnecting) {
    return {
      kind: "pending",
      action: pending.disconnecting ? "disconnect" : "connect",
    };
  }
  if (connector.status === "connected") return { kind: "connected" };
  if (connector.status === "error") {
    return {
      kind: "needs_reauth",
      label: t("Needs reconnecting"),
      actionLabel: t("Reconnect"),
    };
  }
  if (!connector.available) {
    return { kind: "disabled", reason: t("Not available yet") };
  }
  return { kind: "disconnected" };
}

/** "Connected as …" line for a connected card, when the vendor gave a label. */
export function mcpConnectorSubtitle(
  connector: McpConnectorStatus
): string | undefined {
  if (connector.status !== "connected" || !connector.accountLabel) {
    return undefined;
  }
  return t("Connected as {account}", { account: connector.accountLabel });
}
