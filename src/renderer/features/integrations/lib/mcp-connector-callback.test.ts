import { describe, expect, it, mock } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import type { McpConnectorStatus } from "@shared/types";
import { integrationsStatusKeys } from "@renderer/features/integrations/hooks/use-integrations-status";
import { mcpConnectorKeys } from "@renderer/features/integrations/hooks/use-mcp-connector-queries";
import {
  applyMcpConnectorCallback,
  confirmMcpConnectorConnected,
  hasMcpConnectorCallbackView,
  holdMcpConnectorFailure,
  isRepeatOfConnectedClaim,
  registerMcpConnectorCallbackView,
  takeHeldMcpConnectorFailure,
} from "./mcp-connector-callback";

const disconnected: McpConnectorStatus = {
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

const connected: McpConnectorStatus = {
  ...disconnected,
  connected: true,
  status: "connected",
  accountLabel: "Ada Lovelace",
  connectedAt: "2026-10-28T09:00:00.000Z",
};

function seededClient() {
  const queryClient = new QueryClient();
  queryClient.setQueryData(mcpConnectorKeys.list(), [disconnected]);
  queryClient.setQueryData(integrationsStatusKeys.snapshot(), {});
  return queryClient;
}

function isInvalidated(queryClient: QueryClient, queryKey: readonly unknown[]) {
  return queryClient.getQueryState(queryKey)?.isInvalidated === true;
}

const success = { provider: "linear", success: true, errorCode: null };

describe("applyMcpConnectorCallback", () => {
  it("reports connected once a fresh connector list shows it", async () => {
    const queryClient = seededClient();
    const list = mock(async () => [connected]);

    await expect(
      applyMcpConnectorCallback(queryClient, success, list)
    ).resolves.toEqual({ kind: "connected" });
    expect(list).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(mcpConnectorKeys.list())).toEqual([
      connected,
    ]);
    expect(isInvalidated(queryClient, integrationsStatusKeys.snapshot())).toBe(
      true
    );
  });

  it("doesn't trust a success the connector list doesn't show", async () => {
    // e.g. a crafted collabute://open?integration=mcp_linear&status=success
    const queryClient = seededClient();

    await expect(
      applyMcpConnectorCallback(queryClient, success, async () => [disconnected])
    ).resolves.toEqual({ kind: "unconfirmed" });
    await expect(
      applyMcpConnectorCallback(queryClient, success, async () => [
        { ...connected, status: "error" },
      ])
    ).resolves.toEqual({ kind: "unconfirmed" });
    await expect(
      applyMcpConnectorCallback(queryClient, success, async () => {
        throw new Error("offline");
      })
    ).resolves.toEqual({ kind: "unconfirmed" });
  });

  it("maps a claim from another account to the friendly error", async () => {
    const queryClient = seededClient();
    const list = mock(async () => [connected]);

    await expect(
      applyMcpConnectorCallback(
        queryClient,
        { provider: "linear", success: false, errorCode: "claim_wrong_account" },
        list
      )
    ).resolves.toEqual({
      kind: "failed",
      message:
        "This Linear connection wasn't started from this account. Try connecting again.",
    });
    expect(list).not.toHaveBeenCalled();
    expect(isInvalidated(queryClient, mcpConnectorKeys.list())).toBe(true);
  });

  it("maps an expired claim and names an uncached provider", async () => {
    await expect(
      applyMcpConnectorCallback(new QueryClient(), {
        provider: "slack",
        success: false,
        errorCode: "claim_expired",
      })
    ).resolves.toEqual({
      kind: "failed",
      message:
        "This Slack sign-in link expired or was already used. Try connecting again.",
    });
  });
});

describe("confirmMcpConnectorConnected", () => {
  it("is true only when the provider's entry says connected", async () => {
    expect(await confirmMcpConnectorConnected("linear", async () => [connected])).toBe(true);
    expect(await confirmMcpConnectorConnected("slack", async () => [connected])).toBe(false);
    expect(
      await confirmMcpConnectorConnected("linear", async () => [disconnected])
    ).toBe(false);
    expect(
      await confirmMcpConnectorConnected("linear", async () => {
        throw new Error("down");
      })
    ).toBe(false);
  });
});

describe("callback views and held failures", () => {
  it("counts registered views and releases each once", () => {
    expect(hasMcpConnectorCallbackView()).toBe(false);
    const release = registerMcpConnectorCallbackView();
    expect(hasMcpConnectorCallbackView()).toBe(true);
    release();
    release();
    expect(hasMcpConnectorCallbackView()).toBe(false);
  });

  it("hands a held failure to the next taker only", () => {
    const failure = { provider: "linear", success: false, errorCode: "claim_wrong_account" };
    holdMcpConnectorFailure(failure);
    expect(takeHeldMcpConnectorFailure()).toEqual(failure);
    expect(takeHeldMcpConnectorFailure()).toBeNull();
  });
});

describe("isRepeatOfConnectedClaim", () => {
  const expired = { provider: "linear", success: false, errorCode: "claim_expired" };

  it("treats an expired claim as a repeat when the provider is already connected", async () => {
    expect(await isRepeatOfConnectedClaim(expired, async () => [connected])).toBe(true);
  });

  it("keeps an expired claim as a failure when the provider isn't connected", async () => {
    expect(await isRepeatOfConnectedClaim(expired, async () => [disconnected])).toBe(false);
  });

  it("never treats other errors as repeats", async () => {
    const wrong = { ...expired, errorCode: "claim_wrong_account" };
    expect(await isRepeatOfConnectedClaim(wrong, async () => [connected])).toBe(false);
  });

  it("shows nothing for a second click on a link that already connected", async () => {
    const queryClient = seededClient();
    const outcome = await applyMcpConnectorCallback(queryClient, expired, async () => [connected]);
    expect(outcome).toEqual({ kind: "unconfirmed" });
  });
});
