import { describe, expect, it, mock } from "bun:test";
import { IPC_CHANNELS } from "../../shared/types";
import type { McpConnectorStatus } from "../../shared/types";
import {
  claimMcpConnector,
  completeMcpConnectorOAuth,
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
    allowLoopbackHttp: () => false,
    isOffline: () => false,
    warnOffline: () => {},
    ...overrides,
  });
  const invoke = (channel: string, ...args: unknown[]) => {
    const handler = handlers.get(channel);
    if (!handler) throw new Error(`no handler for ${channel}`);
    return handler({}, ...args);
  };
  const deps = {
    apiFetch,
    baseUrl: () => "https://api.test",
    isOffline: () => false,
    warnOffline: () => {},
    ...overrides,
  };
  const claim = (provider: unknown, code: unknown) =>
    claimMcpConnector(deps, provider, code);
  return { apiFetch, openExternal, invoke, claim, deps };
}

const CLAIM = "one-time-claim-code_0123";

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

    it("asks for the DEV build's return target when it has one", async () => {
      const { apiFetch, invoke } = setup(
        () => json(200, { url: "https://mcp.linear.app/authorize?state=abc" }),
        { returnTarget: () => "desktop-dev" }
      );

      await invoke(IPC_CHANNELS.MCP_CONNECTORS_CONNECT, "linear");
      expect(apiFetch).toHaveBeenCalledWith(
        "https://api.test/api/mcp-connectors/linear/oauth/url?returnTo=desktop-dev"
      );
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

    it("refuses a non-https OAuth URL before opening anything", async () => {
      for (const url of [
        "http://mcp.linear.app/authorize",
        "javascript:alert(1)",
        "file:///etc/passwd",
        "collabute://open?integration=mcp_linear&status=success",
        "http://localhost:8080/oauth",
        "not a url",
      ]) {
        const { openExternal, invoke } = setup(() => json(200, { url }));
        await expect(
          invoke(IPC_CHANNELS.MCP_CONNECTORS_CONNECT, "linear")
        ).rejects.toThrow("Blocked unsafe OAuth URL");
        expect(openExternal).not.toHaveBeenCalled();
      }
    });

    it("allows a local http gateway only in dev builds", async () => {
      for (const url of [
        "http://localhost:8080/api/mcp-connectors/linear/oauth/start",
        "http://127.0.0.1:8080/api/mcp-connectors/linear/oauth/start",
      ]) {
        const dev = setup(() => json(200, { url }), {
          allowLoopbackHttp: () => true,
        });
        await expect(
          dev.invoke(IPC_CHANNELS.MCP_CONNECTORS_CONNECT, "linear")
        ).resolves.toEqual({ success: true });
        expect(dev.openExternal).toHaveBeenCalledWith(url);
      }

      const devRemote = setup(
        () => json(200, { url: "http://evil.example/authorize" }),
        { allowLoopbackHttp: () => true }
      );
      await expect(
        devRemote.invoke(IPC_CHANNELS.MCP_CONNECTORS_CONNECT, "linear")
      ).rejects.toThrow("Blocked unsafe OAuth URL");
      expect(devRemote.openExternal).not.toHaveBeenCalled();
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

  it("doesn't expose the claim over IPC", () => {
    const channels = new Set<string>();
    registerMcpConnectorHandlers({
      registry: {
        registerHandler: (channel: string) => {
          channels.add(channel);
        },
      } as McpConnectorHandlerDeps["registry"],
      apiFetch: async () => json(200, {}),
      baseUrl: () => "https://api.test",
      openExternal: async () => true,
      allowLoopbackHttp: () => false,
      isOffline: () => false,
      warnOffline: () => {},
    });
    expect([...channels].some((channel) => channel.includes("claim"))).toBe(
      false
    );
  });

  describe("claim", () => {
    it("POSTs the claim code as JSON and reports success", async () => {
      const { apiFetch, claim } = setup(() => json(200, { connector: linear }));

      await expect(claim("linear", CLAIM)).resolves.toEqual({
        provider: "linear",
        success: true,
        errorCode: null,
      });
      expect(apiFetch).toHaveBeenCalledWith(
        "https://api.test/api/mcp-connectors/linear/claim",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ claim: CLAIM }),
        }
      );
    });

    it("maps each gateway status to its error code", async () => {
      const expected: Array<[number, string]> = [
        [400, "claim_expired"],
        [401, "claim_signed_out"],
        [403, "claim_wrong_account"],
        [404, "claim_expired"],
        [410, "claim_expired"],
        [409, "claim_failed"],
        [429, "claim_failed"],
        [500, "claim_failed"],
        [503, "claim_failed"],
      ];
      for (const [status, errorCode] of expected) {
        const { claim } = setup(() => json(status, { message: "nope" }));
        await expect(claim("linear", CLAIM)).resolves.toEqual({
          provider: "linear",
          success: false,
          errorCode,
        });
      }
    });

    it("reports claim_signed_out when there's no session to send", async () => {
      const { claim } = setup(() => {
        // What fetchWithAuthRetry throws when no token can be produced.
        throw new Error("Not authenticated");
      });

      await expect(claim("linear", CLAIM)).resolves.toMatchObject({
        success: false,
        errorCode: "claim_signed_out",
      });
    });

    it("reports claim_failed when a stored session just couldn't refresh", async () => {
      const { deps } = setup(() => {
        throw new Error("Not authenticated");
      });

      await expect(
        claimMcpConnector({ ...deps, isSignedIn: () => true }, "linear", CLAIM)
      ).resolves.toMatchObject({ success: false, errorCode: "claim_failed" });
    });

    it("reports claim_failed for network errors and offline", async () => {
      const networkError = setup(() => {
        throw new Error("socket hang up");
      });
      await expect(networkError.claim("linear", CLAIM)).resolves.toMatchObject(
        { success: false, errorCode: "claim_failed" }
      );

      const offline = setup(() => json(200, {}), { isOffline: () => true });
      await expect(offline.claim("linear", CLAIM)).resolves.toMatchObject({
        success: false,
        errorCode: "claim_failed",
      });
      expect(offline.apiFetch).not.toHaveBeenCalled();
    });

    it("rejects a malformed claim without calling the gateway", async () => {
      const { apiFetch, claim } = setup(() => json(200, { success: true }));

      for (const code of [
        undefined,
        null,
        "",
        "   ",
        42,
        "a".repeat(15),
        "x".repeat(513),
        `${CLAIM}/..`,
        ` ${CLAIM}`,
        `${CLAIM}=`,
      ]) {
        await expect(claim("linear", code)).resolves.toEqual({
          provider: "linear",
          success: false,
          errorCode: "missing_claim",
        });
      }
      expect(apiFetch).not.toHaveBeenCalled();
    });

    it("rejects bad provider ids without calling the gateway", async () => {
      const { apiFetch, claim } = setup(() => json(200, { success: true }));

      await expect(claim("../linear", CLAIM)).rejects.toThrow(
        "Unknown connector"
      );
      expect(apiFetch).not.toHaveBeenCalled();
    });

    it("never logs the claim code", async () => {
      const warn = console.warn;
      const logged: unknown[] = [];
      console.warn = (...args: unknown[]) => logged.push(...args);
      try {
        await setup(() => json(403, {})).claim("linear", CLAIM);
        await setup(() => {
          throw new Error(`boom ${CLAIM}`);
        }).claim("linear", CLAIM);
      } finally {
        console.warn = warn;
      }
      expect(logged.length).toBeGreaterThan(0);
      expect(JSON.stringify(logged.map(String))).not.toContain(CLAIM);
    });
  });

  describe("completeMcpConnectorOAuth", () => {
    it("claims a pending link and reports the gateway's answer", async () => {
      const { apiFetch, deps } = setup(() => json(200, { connector: linear }));

      await expect(
        completeMcpConnectorOAuth(deps, {
          provider: "linear",
          status: "pending",
          claim: CLAIM,
        })
      ).resolves.toEqual({ provider: "linear", success: true, errorCode: null });
      expect(apiFetch).toHaveBeenCalledTimes(1);
    });

    it("reports a refused claim as an error", async () => {
      const { deps } = setup(() => json(410, {}));

      await expect(
        completeMcpConnectorOAuth(deps, {
          provider: "linear",
          status: "pending",
          claim: CLAIM,
        })
      ).resolves.toEqual({
        provider: "linear",
        success: false,
        errorCode: "claim_expired",
      });
    });

    it("forwards an error link without calling the gateway", async () => {
      const { apiFetch, deps } = setup(() => json(200, {}));

      await expect(
        completeMcpConnectorOAuth(deps, {
          provider: "linear",
          status: "error",
          errorCode: "access_denied",
        })
      ).resolves.toEqual({
        provider: "linear",
        success: false,
        errorCode: "access_denied",
      });
      expect(apiFetch).not.toHaveBeenCalled();
    });

    it("passes a bare success on without calling the gateway", async () => {
      // The renderer confirms it against the connector list.
      const { apiFetch, deps } = setup(() => json(200, {}));

      await expect(
        completeMcpConnectorOAuth(deps, { provider: "linear", status: "success" })
      ).resolves.toEqual({ provider: "linear", success: true, errorCode: null });
      expect(apiFetch).not.toHaveBeenCalled();
    });
  });
});
