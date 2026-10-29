import { IPC_CHANNELS } from "../../shared/types";
import type { McpConnectorStatus } from "../../shared/types";
import { readIntegrationApiError } from "../lib/read-integration-api-error";
import type { IpcHandlerRegistry } from "../utils/ipc-handler-registry";

/**
 * Per-user remote MCP connectors (Linear today, Slack later), served by the
 * gateway under /api/mcp-connectors. Connecting opens the vendor's OAuth page
 * in the browser; the gateway finishes by redirecting to
 * collabute://open?integration=mcp_<provider>&status=…, which index.ts turns
 * into MCP_CONNECTORS_CALLBACK for the renderer.
 *
 * Kept free of Electron imports so the handlers can be tested directly.
 */
export interface McpConnectorHandlerDeps {
  registry: Pick<IpcHandlerRegistry, "registerHandler">;
  /** Authenticated gateway fetch (fetchWithAuthRetry). */
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
  baseUrl: () => string;
  /** Opens a URL in the system browser; resolves false when the URL is refused. */
  openExternal: (url: string) => Promise<boolean>;
  isOffline: () => boolean;
  warnOffline: (label: string) => void;
}

const PROVIDER_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

function assertProviderId(provider: unknown): string {
  if (typeof provider !== "string" || !PROVIDER_ID.test(provider)) {
    throw new Error("Unknown connector");
  }
  return provider;
}

function ensureOnline(deps: McpConnectorHandlerDeps, label: string): void {
  if (deps.isOffline()) {
    deps.warnOffline(label);
    throw new Error("Offline");
  }
}

function isConnectorStatus(value: unknown): value is McpConnectorStatus {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.provider === "string" &&
    typeof record.displayName === "string" &&
    typeof record.connected === "boolean"
  );
}

export async function listMcpConnectors(
  deps: McpConnectorHandlerDeps
): Promise<McpConnectorStatus[]> {
  ensureOnline(deps, "MCP_CONNECTORS_LIST");
  const response = await deps.apiFetch(`${deps.baseUrl()}/api/mcp-connectors`);
  if (!response.ok) {
    // Throw so React Query keeps the last good list instead of caching "none".
    throw new Error(
      await readIntegrationApiError(response, "Couldn't load connectors")
    );
  }
  const body = (await response.json()) as { connectors?: unknown };
  return Array.isArray(body.connectors)
    ? body.connectors.filter(isConnectorStatus)
    : [];
}

/** Fetches the provider's OAuth URL and opens it in the browser. */
export async function connectMcpConnector(
  deps: McpConnectorHandlerDeps,
  providerInput: unknown
): Promise<{ success: true }> {
  const provider = assertProviderId(providerInput);
  ensureOnline(deps, "MCP_CONNECTORS_CONNECT");
  const response = await deps.apiFetch(
    `${deps.baseUrl()}/api/mcp-connectors/${encodeURIComponent(provider)}/oauth/url?returnTo=desktop`
  );
  if (!response.ok) {
    throw new Error(
      await readIntegrationApiError(response, "Couldn't start the connection")
    );
  }
  const { url } = (await response.json()) as { url?: unknown };
  if (typeof url !== "string" || !url) {
    throw new Error("No OAuth URL received");
  }
  if (!(await deps.openExternal(url))) {
    throw new Error("Blocked unsafe OAuth URL");
  }
  return { success: true };
}

export async function disconnectMcpConnector(
  deps: McpConnectorHandlerDeps,
  providerInput: unknown
): Promise<{ success: true }> {
  const provider = assertProviderId(providerInput);
  ensureOnline(deps, "MCP_CONNECTORS_DISCONNECT");
  const response = await deps.apiFetch(
    `${deps.baseUrl()}/api/mcp-connectors/${encodeURIComponent(provider)}/disconnect`,
    { method: "POST" }
  );
  if (!response.ok) {
    throw new Error(
      await readIntegrationApiError(response, "Couldn't disconnect")
    );
  }
  return { success: true };
}

export function registerMcpConnectorHandlers(
  deps: McpConnectorHandlerDeps
): void {
  deps.registry.registerHandler(IPC_CHANNELS.MCP_CONNECTORS_LIST, () =>
    listMcpConnectors(deps)
  );
  deps.registry.registerHandler(
    IPC_CHANNELS.MCP_CONNECTORS_CONNECT,
    (_event, provider: unknown) => connectMcpConnector(deps, provider)
  );
  deps.registry.registerHandler(
    IPC_CHANNELS.MCP_CONNECTORS_DISCONNECT,
    (_event, provider: unknown) => disconnectMcpConnector(deps, provider)
  );
}
