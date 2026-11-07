import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { integrationsStatusKeys } from "./use-integrations-status";

/** Per-user remote MCP connectors (gateway /api/mcp-connectors). */
export const mcpConnectorKeys = {
  all: ["mcp-connectors"] as const,
  list: () => [...mcpConnectorKeys.all, "list"] as const,
};

export function useMcpConnectors() {
  return useQuery({
    queryKey: mcpConnectorKeys.list(),
    queryFn: () => window.collabute.mcpConnectors.list(),
    staleTime: 60 * 1000,
    gcTime: 15 * 60 * 1000,
    // Picks up a connection finished in the browser even if the deep link
    // never reached the app.
    refetchOnWindowFocus: true,
    retry: 1,
  });
}

/** Opens the provider's OAuth page; the result arrives via onCallback. */
export function useConnectMcpConnector() {
  return useMutation({
    mutationFn: (provider: string) =>
      window.collabute.mcpConnectors.connect(provider),
  });
}

/**
 * After a disconnect: the connector list, and the integrations snapshot that
 * reports Linear's status from it (or @Linear lingers in the mention list).
 */
export function invalidateAfterMcpConnectorDisconnect(
  queryClient: QueryClient
): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: mcpConnectorKeys.all }),
    queryClient.invalidateQueries({
      queryKey: integrationsStatusKeys.snapshot(),
    }),
  ]);
}

export function useDisconnectMcpConnector() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (provider: string) =>
      window.collabute.mcpConnectors.disconnect(provider),
    onSettled: () => invalidateAfterMcpConnectorDisconnect(queryClient),
  });
}
