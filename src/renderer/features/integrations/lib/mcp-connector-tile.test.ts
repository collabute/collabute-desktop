import { describe, expect, it } from "bun:test";
import type { McpConnectorStatus } from "@shared/types";
import {
  mcpConnectorLogo,
  mcpConnectorSubtitle,
  mcpConnectorTileStatus,
} from "./mcp-connector-tile";

const base: McpConnectorStatus = {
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
const idle = { connecting: false, disconnecting: false };

describe("mcpConnectorTileStatus", () => {
  it("offers Connect when there is no connection", () => {
    expect(mcpConnectorTileStatus(base, idle)).toEqual({
      kind: "disconnected",
    });
  });

  it("shows a connected connection", () => {
    expect(
      mcpConnectorTileStatus(
        { ...base, connected: true, status: "connected" },
        idle
      )
    ).toEqual({ kind: "connected" });
  });

  it("asks for a reconnect when the stored connection broke", () => {
    expect(
      mcpConnectorTileStatus(
        { ...base, status: "error", lastError: "invalid_grant" },
        idle
      )
    ).toEqual({
      kind: "needs_reauth",
      label: "Needs reconnecting",
      actionLabel: "Reconnect",
    });
  });

  it("disables a provider the gateway can't serve yet", () => {
    expect(mcpConnectorTileStatus({ ...base, available: false }, idle)).toEqual(
      { kind: "disabled", reason: "Not available yet" }
    );
  });

  it("shows progress while connecting or disconnecting", () => {
    expect(
      mcpConnectorTileStatus(base, { connecting: true, disconnecting: false })
    ).toEqual({ kind: "pending", action: "connect" });
    expect(
      mcpConnectorTileStatus(
        { ...base, connected: true, status: "connected" },
        { connecting: false, disconnecting: true }
      )
    ).toEqual({ kind: "pending", action: "disconnect" });
  });
});

describe("mcpConnectorSubtitle", () => {
  it("names the connected account", () => {
    expect(
      mcpConnectorSubtitle({
        ...base,
        connected: true,
        status: "connected",
        accountLabel: "Ada Lovelace",
      })
    ).toBe("Connected as Ada Lovelace");
  });

  it("stays empty without a label or connection", () => {
    expect(
      mcpConnectorSubtitle({ ...base, connected: true, status: "connected" })
    ).toBeUndefined();
    expect(
      mcpConnectorSubtitle({ ...base, accountLabel: "Ada Lovelace" })
    ).toBeUndefined();
  });
});

describe("mcpConnectorLogo", () => {
  it("uses the brand mark when known and a neutral mark otherwise", () => {
    expect(mcpConnectorLogo("linear")).toBe("/linear-icon.png");
    expect(mcpConnectorLogo("slack")).toBe("/slack-logo.png");
    expect(mcpConnectorLogo("acme")).toBe("/logo.png");
  });
});
