import { IPC_CHANNELS } from "../../shared/types";
import type {
  McpConnectorCallbackResult,
  McpConnectorStatus,
} from "../../shared/types";
import {
  normalizeMcpConnectorClaim,
  type McpConnectorOAuthCompletion,
} from "../lib/integration-oauth-completion";
import { readIntegrationApiError } from "../lib/read-integration-api-error";
import type { IpcHandlerRegistry } from "../utils/ipc-handler-registry";

/**
 * Per-user remote MCP connectors (Linear today, Slack later), served by the
 * gateway under /api/mcp-connectors. Connecting opens the vendor's OAuth page
 * in the browser; the gateway finishes by redirecting to
 * collabute://open?integration=mcp_<provider>&status=pending&claim=<code>.
 * index.ts claims that code for the signed-in user (claimMcpConnector), so a
 * link started from someone else's account can't attach their connection to
 * this one, then sends the outcome to the renderer on MCP_CONNECTORS_CALLBACK.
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
  /** True in unpackaged (dev) builds, where a local gateway serves http://localhost. */
  allowLoopbackHttp: () => boolean;
  /**
   * Where the gateway sends the browser back: `desktop` (collabute://) or
   * `desktop-dev` (collabute-dev://, the DEV build's scheme). Defaults to `desktop`.
   */
  returnTarget?: () => "desktop" | "desktop-dev";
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

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1"]);

/** The vendor's authorize page must be https (a local http gateway in dev only). */
function isAllowedOAuthUrl(url: string, allowLoopbackHttp: boolean): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol === "https:") return true;
  return (
    allowLoopbackHttp &&
    parsed.protocol === "http:" &&
    LOOPBACK_HOSTS.has(parsed.hostname)
  );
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
    `${deps.baseUrl()}/api/mcp-connectors/${encodeURIComponent(provider)}/oauth/url?returnTo=${deps.returnTarget?.() ?? "desktop"}`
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
  if (
    !isAllowedOAuthUrl(url, deps.allowLoopbackHttp()) ||
    !(await deps.openExternal(url))
  ) {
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

export type McpConnectorClaimDeps = Pick<
  McpConnectorHandlerDeps,
  "apiFetch" | "baseUrl" | "isOffline" | "warnOffline"
> & {
  /**
   * Whether a session is stored. fetchWithAuthRetry also says "Not
   * authenticated" when a refresh fails on a flaky network, which is a
   * connection problem, not a sign-out.
   */
  isSignedIn?: () => boolean;
};

/** fetchWithAuthRetry throws this when no access token can be produced. */
const NOT_AUTHENTICATED = "Not authenticated";

/**
 * Finishes a browser connection by claiming its one-time code for the
 * signed-in user (POST /api/mcp-connectors/:provider/claim). Only a malformed
 * provider id throws; every other failure comes back as an error code the
 * renderer maps to copy (describeMcpConnectorError):
 * - malformed claim (never sent): missing_claim
 * - 401 after the auth retry, or no session: claim_signed_out
 * - 403 (started from another account): claim_wrong_account
 * - 400 / 404 / 410 (malformed, unknown provider, unknown/expired/used): claim_expired
 * - 5xx, other statuses, network errors or offline: claim_failed
 * Never logs the code.
 */
export async function claimMcpConnector(
  deps: McpConnectorClaimDeps,
  providerInput: unknown,
  claimInput: unknown
): Promise<McpConnectorCallbackResult> {
  const provider = assertProviderId(providerInput);
  const fail = (errorCode: string): McpConnectorCallbackResult => ({
    provider,
    success: false,
    errorCode,
  });

  const claim = normalizeMcpConnectorClaim(claimInput);
  if (!claim) return fail("missing_claim");
  if (deps.isOffline()) {
    deps.warnOffline("MCP_CONNECTORS_CLAIM");
    return fail("claim_failed");
  }

  let response: Response;
  try {
    response = await deps.apiFetch(
      `${deps.baseUrl()}/api/mcp-connectors/${encodeURIComponent(provider)}/claim`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ claim }),
      }
    );
  } catch (error) {
    if (error instanceof Error && error.message === NOT_AUTHENTICATED) {
      if (deps.isSignedIn?.()) {
        console.warn(`[McpConnectors] ${provider} claim failed: token refresh failed`);
        return fail("claim_failed");
      }
      console.warn(`[McpConnectors] ${provider} claim skipped: signed out`);
      return fail("claim_signed_out");
    }
    // Only the error's name: a message could echo the request.
    console.warn(
      `[McpConnectors] ${provider} claim request failed:`,
      error instanceof Error ? error.name : "unknown error"
    );
    return fail("claim_failed");
  }

  if (response.ok) return { provider, success: true, errorCode: null };

  console.warn(`[McpConnectors] ${provider} claim refused: ${response.status}`);
  switch (response.status) {
    case 401:
      return fail("claim_signed_out");
    case 403:
      return fail("claim_wrong_account");
    case 400:
    case 404:
    case 410:
      return fail("claim_expired");
    default:
      return fail("claim_failed");
  }
}

/**
 * The outcome to send on MCP_CONNECTORS_CALLBACK for a parsed
 * collabute://open?integration=mcp_<provider> link. A pending link is
 * claimed for the signed-in user first. A bare `status=success` is passed on
 * as reported; the renderer only shows it as connected once the connector
 * list agrees, since anyone can craft that link.
 */
export async function completeMcpConnectorOAuth(
  deps: McpConnectorClaimDeps,
  completion: McpConnectorOAuthCompletion
): Promise<McpConnectorCallbackResult> {
  switch (completion.status) {
    case "pending":
      return claimMcpConnector(deps, completion.provider, completion.claim);
    case "success":
      return { provider: completion.provider, success: true, errorCode: null };
    case "error":
      return {
        provider: completion.provider,
        success: false,
        errorCode: completion.errorCode,
      };
  }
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
