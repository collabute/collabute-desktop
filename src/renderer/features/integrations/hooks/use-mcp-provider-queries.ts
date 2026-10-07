import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { integrationsStatusKeys } from "./use-integrations-status";

export const mcpProviderKeys = {
  all: ["mcp-provider-integrations"] as const,
  status: (provider: "github" | "posthog") =>
    [...mcpProviderKeys.all, provider, "status"] as const,
  projects: () => [...mcpProviderKeys.all, "posthog", "projects"] as const,
};

export function useGithubMcpStatus() {
  return useQuery({
    queryKey: mcpProviderKeys.status("github"),
    queryFn: () => window.collabute.githubMcp.getStatus(),
    staleTime: 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
    // A failed check throws (it isn't "disconnected"); don't stall the
    // Implement strip behind several retries.
    retry: 1,
  });
}

export function usePosthogMcpStatus() {
  return useQuery({
    queryKey: mcpProviderKeys.status("posthog"),
    queryFn: () => window.collabute.posthogMcp.getStatus(),
    staleTime: 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function useConnectGithubMcp() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => window.collabute.githubMcp.connect(),
    onSuccess: (result) => {
      if (result.success) {
        queryClient.invalidateQueries({ queryKey: mcpProviderKeys.status("github") });
        queryClient.invalidateQueries({ queryKey: integrationsStatusKeys.snapshot() });
      }
    },
  });
}

export function useDisconnectGithubMcp() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => window.collabute.githubMcp.disconnect(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: mcpProviderKeys.status("github") });
      queryClient.invalidateQueries({ queryKey: integrationsStatusKeys.snapshot() });
    },
  });
}

export function useConnectPosthogMcp() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => window.collabute.posthogMcp.connect(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: mcpProviderKeys.status("posthog") });
      queryClient.invalidateQueries({ queryKey: mcpProviderKeys.projects() });
      queryClient.invalidateQueries({ queryKey: integrationsStatusKeys.snapshot() });
    },
  });
}

export function usePosthogMcpProjects(enabled: boolean) {
  return useQuery({
    queryKey: mcpProviderKeys.projects(),
    queryFn: () => window.collabute.posthogMcp.getProjects(),
    enabled,
    staleTime: 60 * 1000,
    gcTime: 15 * 60 * 1000,
  });
}

export function useSelectPosthogMcpProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (projectId: string) =>
      window.collabute.posthogMcp.selectProject(projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: mcpProviderKeys.status("posthog") });
      queryClient.invalidateQueries({ queryKey: mcpProviderKeys.projects() });
      queryClient.invalidateQueries({ queryKey: integrationsStatusKeys.snapshot() });
    },
  });
}

export function useDisconnectPosthogMcp() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => window.collabute.posthogMcp.disconnect(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: mcpProviderKeys.status("posthog") });
      queryClient.invalidateQueries({ queryKey: mcpProviderKeys.projects() });
      queryClient.invalidateQueries({ queryKey: integrationsStatusKeys.snapshot() });
    },
  });
}
