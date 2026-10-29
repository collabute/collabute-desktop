import { describe, expect, it, mock } from "bun:test";
import { IPC_CHANNELS } from "../../shared/types";
import type { McpConnectorStatus } from "../../shared/types";
import {
  registerMcpConnectorHandlers,
  type McpConnectorHandlerDeps,
} from "./mcp-connectors";

type Handler = (event: unknown, ...args: unknown[]) => unknown;

const linear: McpConnectorStatus = {
  provider: "linear",
  displayName: "Linear",
  serverUrl: "https://mcp.linear.app/mcp",
  authMode: "dcr",
  available: true,
  connected: true,
  status: "connected",
  accountLabel: "Ada Lovelace",
  scopes: [],
  connectedAt: "2026-10-28T09:00:00.000Z",
  lastError: null,
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function setup(
  respond: (url: string, init?: RequestInit) => Response,
  overrides: Partial<McpConnectorHandlerDeps> = {}
) {
  const handlers = new Map<string, Handler>();
  const apiFetch = mock(async (url: string, init?: RequestInit) =>
    respond(url, init)
  );
  const openExternal = mock(async (_url: string) => true);
  registerMcpConnectorHandlers({
    registry: {
      registerHandler: (channel: string, handler: Handler) => {
        handlers.set(channel, handler);
      },
    } as McpConnectorHandlerDeps["registry"],
    apiFetch,
    baseUrl: () => "https://api.test",
    openExternal,
    isOffline: () => false,
    warnOffline: () => {},
    ...overrides,
  });
  const invoke = (channel: string, ...args: unknown[]) => {
    const handler = handlers.get(channel);
    if (!handler) throw new Error(`no handler for ${channel}`);
    return handler({}, ...args);
  };
  return { apiFetch, openExternal, invoke };
}

describe("MCP connector IPC handlers", () => {
  describe("list", () => {
    it("returns the gateway's connectors", async () => {
      const { apiFetch, invoke } = setup(() =>
        json(200, { connectors: [linear, { provider: 42 }] })
      );

      await expect(invoke(IPC_CHANNELS.MCP_CONNECTORS_LIST)).resolves.toEqual([
        linear,
      ]);
      expect(apiFetch).toHaveBeenCalledWith(
        "https://api.test/api/mcp-connectors"
      );
    });

    it("throws on a failed response instead of reporting no connectors", async () => {
      const { invoke } = setup(() => json(503, { message: "Gateway down" }));

      await expect(invoke(IPC_CHANNELS.MCP_CONNECTORS_LIST)).rejects.toThrow(
        "Gateway down"
      );
    });

    it("throws when offline without calling the gateway", async () => {
      const { apiFetch, invoke } = setup(() => json(200, { connectors: [] }), {
        isOffline: () => true,
      });

      await expect(invoke(IPC_CHANNELS.MCP_CONNECTORS_LIST)).rejects.toThrow(
        "Offline"
      );
      expect(apiFetch).not.toHaveBeenCalled();
    });
  });

  describe("connect", () => {
    it("asks for a desktop OAuth URL and opens it in the browser", async () => {
      const authorizeUrl = "https://mcp.linear.app/authorize?state=abc";
      const { apiFetch, openExternal, invoke } = setup(() =>
        json(200, { url: authorizeUrl })
      );

      await expect(
        invoke(IPC_CHANNELS.MCP_CONNECTORS_CONNECT, "linear")
      ).resolves.toEqual({ success: true });
      expect(apiFetch).toHaveBeenCalledWith(
        "https://api.test/api/mcp-connectors/linear/oauth/url?returnTo=desktop"
      );
      expect(openExternal).toHaveBeenCalledWith(authorizeUrl);
    });

    it("surfaces the gateway's message when the provider isn't configured", async () => {
      const { openExternal, invoke } = setup(() =>
        json(503, { message: "Linear connector is not configured" })
      );

      await expect(
        invoke(IPC_CHANNELS.MCP_CONNECTORS_CONNECT, "linear")
      ).rejects.toThrow("Linear connector is not configured");
      expect(openExternal).not.toHaveBeenCalled();
    });

    it("fails when the browser refuses the URL", async () => {
      const { invoke } = setup(
        () => json(200, { url: "javascript:alert(1)" }),
        {
          openExternal: async () => false,
        }
      );

      await expect(
        invoke(IPC_CHANNELS.MCP_CONNECTORS_CONNECT, "linear")
      ).rejects.toThrow("Blocked unsafe OAuth URL");
    });

    it("rejects provider ids that aren't a plain slug", async () => {
      const { apiFetch, invoke } = setup(() => json(200, { url: "x" }));

      for (const provider of ["../admin", "Linear", "", undefined]) {
        await expect(
          invoke(IPC_CHANNELS.MCP_CONNECTORS_CONNECT, provider)
        ).rejects.toThrow("Unknown connector");
      }
      expect(apiFetch).not.toHaveBeenCalled();
    });
  });

  describe("disconnect", () => {
    it("POSTs to the provider's disconnect route", async () => {
      const { apiFetch, invoke } = setup(() => json(200, { success: true }));

      await expect(
        invoke(IPC_CHANNELS.MCP_CONNECTORS_DISCONNECT, "linear")
      ).resolves.toEqual({ success: true });
      expect(apiFetch).toHaveBeenCalledWith(
        "https://api.test/api/mcp-connectors/linear/disconnect",
        { method: "POST" }
      );
    });

    it("throws when the gateway rejects the disconnect", async () => {
      const { invoke } = setup(() =>
        json(404, { message: "Unknown MCP connector: nope" })
      );

      await expect(
        invoke(IPC_CHANNELS.MCP_CONNECTORS_DISCONNECT, "nope")
      ).rejects.toThrow("Unknown MCP connector: nope");
    });
  });
});
