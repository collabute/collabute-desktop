import { useQuery } from "@tanstack/react-query";
import { linearStatusFromMcpConnectors } from "@shared/lib/linear-connector-status";
import { mcpConnectorKeys } from "@renderer/features/integrations/hooks/use-mcp-connector-queries";

/**
 * The signed-in user's Linear connection, read from the gateway's MCP
 * connector list so it agrees with Settings › Connectors.
 */
export function useLinearStatus() {
  return useQuery({
    queryKey: mcpConnectorKeys.list(),
    queryFn: () => window.collabute.mcpConnectors.list(),
    select: linearStatusFromMcpConnectors,
    staleTime: 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    retry: 2,
  });
}
