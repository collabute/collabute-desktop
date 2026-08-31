import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { disconnectedCodingAgentStatus } from "@shared/lib/implementation";
import type {
  CodingAgentConnectInput,
  CodingAgentProvider,
} from "@shared/types";
import { integrationsStatusKeys } from "./use-integrations-status";

export const codingAgentKeys = {
  all: ["coding-agents"] as const,
  status: (provider: CodingAgentProvider) =>
    [...codingAgentKeys.all, provider, "status"] as const,
};

export function useCodingAgentStatus(provider: CodingAgentProvider) {
  return useQuery({
    queryKey: codingAgentKeys.status(provider),
    queryFn: () => window.collabute.codingAgents.getStatus(provider),
    placeholderData: disconnectedCodingAgentStatus(provider),
    staleTime: 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function useConnectCodingAgent(provider: CodingAgentProvider) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CodingAgentConnectInput) =>
      window.collabute.codingAgents.connect(provider, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: codingAgentKeys.status(provider) });
      queryClient.invalidateQueries({ queryKey: integrationsStatusKeys.snapshot() });
    },
  });
}

export function useDisconnectCodingAgent(provider: CodingAgentProvider) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => window.collabute.codingAgents.disconnect(provider),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: codingAgentKeys.status(provider) });
      queryClient.invalidateQueries({ queryKey: integrationsStatusKeys.snapshot() });
    },
  });
}

export function useCodingAgentConnections() {
  const cursorStatusQuery = useCodingAgentStatus("cursor");
  const temboStatusQuery = useCodingAgentStatus("tembo");
  const connectCursor = useConnectCodingAgent("cursor");
  const connectTembo = useConnectCodingAgent("tembo");
  const disconnectCursor = useDisconnectCodingAgent("cursor");
  const disconnectTembo = useDisconnectCodingAgent("tembo");

  return {
    cursorStatus:
      cursorStatusQuery.data ?? disconnectedCodingAgentStatus("cursor"),
    temboStatus:
      temboStatusQuery.data ?? disconnectedCodingAgentStatus("tembo"),
    connectCursor,
    connectTembo,
    disconnectCursor,
    disconnectTembo,
  };
}
