import type { QueryClient } from "@tanstack/react-query";
import type { McpConnectorCallbackResult, McpConnectorStatus } from "@shared/types";
import { integrationsStatusKeys } from "@renderer/features/integrations/hooks/use-integrations-status";
import { mcpConnectorKeys } from "@renderer/features/integrations/hooks/use-mcp-connector-queries";
import { describeMcpConnectorError } from "./mcp-connector-errors";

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

/**
 * Handles main's MCP_CONNECTORS_CALLBACK (sent once a deep link is claimed or
 * fails): refreshes the connector list and the integrations snapshot, whose
 * Linear status comes from that list, and returns the error copy to show, or
 * null on success.
 */
export function applyMcpConnectorCallback(
  queryClient: QueryClient,
  result: McpConnectorCallbackResult
): string | null {
  void queryClient.invalidateQueries({ queryKey: mcpConnectorKeys.all });
  void queryClient.invalidateQueries({ queryKey: integrationsStatusKeys.all });
  if (result.success) return null;
  return describeMcpConnectorError(
    mcpConnectorDisplayName(queryClient, result.provider),
    result.errorCode
  );
}
