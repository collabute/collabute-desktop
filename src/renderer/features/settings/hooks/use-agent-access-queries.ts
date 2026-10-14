import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { t } from "@renderer/lib/i18n";

export const agentAccessKeys = {
  all: ["agent-access"] as const,
  mcpConnections: () => [...agentAccessKeys.all, "mcp-connections"] as const,
  apiKeys: () => [...agentAccessKeys.all, "api-keys"] as const,
};

export function useMcpConnections() {
  return useQuery({
    queryKey: agentAccessKeys.mcpConnections(),
    queryFn: async () => {
      const connections = await window.collabute.agentAccess.listMcpConnections();
      if (!connections) {
        throw new Error(t("Couldn't load connected apps."));
      }
      return connections;
    },
  });
}

/** Active keys only: the gateway also returns revoked and expired ones. */
export function useApiKeys() {
  return useQuery({
    queryKey: agentAccessKeys.apiKeys(),
    queryFn: async () => {
      const keys = await window.collabute.agentAccess.listApiKeys();
      return (keys ?? []).filter((key) => key.status === "active");
    },
  });
}

export function useRevokeMcpConnection() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (connectionId: string) => {
      const result =
        await window.collabute.agentAccess.revokeMcpConnection(connectionId);
      if (!result.success) {
        throw new Error(result.error ?? t("Couldn't revoke this app."));
      }
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: agentAccessKeys.mcpConnections(),
      });
    },
  });
}

export function useRevokeApiKey() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (keyId: string) => {
      const result = await window.collabute.agentAccess.revokeApiKey(keyId);
      if (!result.success) {
        throw new Error(result.error ?? t("Couldn't revoke this key."));
      }
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: agentAccessKeys.apiKeys() });
    },
  });
}
