import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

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

export function useDisconnectMcpConnector() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (provider: string) =>
      window.collabute.mcpConnectors.disconnect(provider),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: mcpConnectorKeys.all }),
  });
}
