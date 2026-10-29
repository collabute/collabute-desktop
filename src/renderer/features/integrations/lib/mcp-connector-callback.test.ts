import { describe, expect, it } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import type { McpConnectorStatus } from "@shared/types";
import { integrationsStatusKeys } from "@renderer/features/integrations/hooks/use-integrations-status";
import { mcpConnectorKeys } from "@renderer/features/integrations/hooks/use-mcp-connector-queries";
import { applyMcpConnectorCallback } from "./mcp-connector-callback";

const linear: McpConnectorStatus = {
  provider: "linear",
  displayName: "Linear",
  serverUrl: "https://mcp.linear.app/mcp",
  authMode: "dcr",
  available: true,
  connected: false,
  status: "disconnected",
  accountLabel: null,
  scopes: [],
  connectedAt: null,
  lastError: null,
};

function seededClient() {
  const queryClient = new QueryClient();
  queryClient.setQueryData(mcpConnectorKeys.list(), [linear]);
  queryClient.setQueryData(integrationsStatusKeys.snapshot(), {});
  return queryClient;
}

function isInvalidated(queryClient: QueryClient, queryKey: readonly unknown[]) {
  return queryClient.getQueryState(queryKey)?.isInvalidated === true;
}

describe("applyMcpConnectorCallback", () => {
  it("refreshes the connector list and integrations snapshot after a claim succeeds", () => {
    const queryClient = seededClient();

    expect(
      applyMcpConnectorCallback(queryClient, {
        provider: "linear",
        success: true,
        errorCode: null,
      })
    ).toBeNull();
    expect(isInvalidated(queryClient, mcpConnectorKeys.list())).toBe(true);
    expect(isInvalidated(queryClient, integrationsStatusKeys.snapshot())).toBe(
      true
    );
  });

  it("maps a claim from another account (4xx) to the friendly error", () => {
    const queryClient = seededClient();

    expect(
      applyMcpConnectorCallback(queryClient, {
        provider: "linear",
        success: false,
        errorCode: "claim_wrong_account",
      })
    ).toBe(
      "This Linear connection wasn't started from this account. Try connecting again."
    );
    expect(isInvalidated(queryClient, mcpConnectorKeys.list())).toBe(true);
  });

  it("maps an expired claim and names an uncached provider", () => {
    expect(
      applyMcpConnectorCallback(new QueryClient(), {
        provider: "slack",
        success: false,
        errorCode: "claim_expired",
      })
    ).toBe(
      "This Slack sign-in link expired or was already used. Try connecting again."
    );
  });
});
