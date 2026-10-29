import type { QueryClient } from "@tanstack/react-query";
import type { McpConnectorCallbackResult, McpConnectorStatus } from "@shared/types";
import { integrationsStatusKeys } from "@renderer/features/integrations/hooks/use-integrations-status";
import { mcpConnectorKeys } from "@renderer/features/integrations/hooks/use-mcp-connector-queries";
import { describeMcpConnectorError } from "./mcp-connector-errors";

type ListConnectors = () => Promise<McpConnectorStatus[]>;

const listFromMain: ListConnectors = () => window.collabute.mcpConnectors.list();

/** The connector's display name from the cached list, else a capitalized id. */
export function mcpConnectorDisplayName(
  queryClient: QueryClient,
  provider: string
): string {
  return (
    queryClient
      .getQueryData<McpConnectorStatus[]>(mcpConnectorKeys.list())
      ?.find((connector) => connector.provider === provider)?.displayName ??
    provider.charAt(0).toUpperCase() + provider.slice(1)
  );
}

export function isMcpConnectorConnected(
  connectors: readonly McpConnectorStatus[] | undefined,
  provider: string
): boolean {
  return Boolean(
    connectors?.some(
      (connector) =>
        connector.provider === provider && connector.status === "connected"
    )
  );
}

/**
 * Asks the gateway whether the provider is connected. A success callback is
 * only a hint: anyone can craft collabute://open?...&status=success, so the
 * UI shows "connected" only once the connector list agrees.
 */
export async function confirmMcpConnectorConnected(
  provider: string,
  listConnectors: ListConnectors = listFromMain
): Promise<boolean> {
  try {
    return isMcpConnectorConnected(await listConnectors(), provider);
  } catch {
    return false;
  }
}

export type McpConnectorCallbackOutcome =
  | { kind: "connected" }
  /** Reported success the connector list doesn't show (yet): change nothing. */
  | { kind: "unconfirmed" }
  | { kind: "failed"; message: string };

/**
 * Handles main's MCP_CONNECTORS_CALLBACK (sent once a deep link is claimed or
 * fails). A success is confirmed against a fresh connector list, which also
 * updates the cached list; the integrations snapshot, whose Linear status
 * comes from that list, is refreshed either way. A failure returns its copy.
 */
export async function applyMcpConnectorCallback(
  queryClient: QueryClient,
  result: McpConnectorCallbackResult,
  listConnectors: ListConnectors = listFromMain
): Promise<McpConnectorCallbackOutcome> {
  void queryClient.invalidateQueries({ queryKey: integrationsStatusKeys.all });

  if (!result.success) {
    void queryClient.invalidateQueries({ queryKey: mcpConnectorKeys.all });
    return {
      kind: "failed",
      message: describeMcpConnectorError(
        mcpConnectorDisplayName(queryClient, result.provider),
        result.errorCode
      ),
    };
  }

  try {
    const connectors = await queryClient.fetchQuery({
      queryKey: mcpConnectorKeys.list(),
      queryFn: listConnectors,
      staleTime: 0,
    });
    return isMcpConnectorConnected(connectors, result.provider)
      ? { kind: "connected" }
      : { kind: "unconfirmed" };
  } catch {
    return { kind: "unconfirmed" };
  }
}
