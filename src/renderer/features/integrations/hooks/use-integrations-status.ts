import { useQuery } from "@tanstack/react-query";
import type { IntegrationsStatusSnapshot } from "@shared/types";

export const integrationsStatusKeys = {
  all: ["integrations-status"] as const,
  snapshot: () => [...integrationsStatusKeys.all, "snapshot"] as const,
};

export function normalizeIntegrationsStatusSnapshot(
  snapshot?: Partial<IntegrationsStatusSnapshot> | null
): IntegrationsStatusSnapshot {
  return {
    google: snapshot?.google ?? { connected: false },
    outlook: snapshot?.outlook ?? { connected: false },
    linear: snapshot?.linear ?? {
      connected: false,
      teamId: null,
      teamName: null,
      lastSyncedAt: null,
    },
    jira: snapshot?.jira ?? {
      connected: false,
      cloudId: null,
      siteUrl: null,
      siteName: null,
      projectId: null,
      projectName: null,
      lastSyncedAt: null,
    },
    slack: snapshot?.slack ?? {
      connected: false,
      workspaceName: null,
      workspaceId: null,
      installedAt: null,
    },
    teams: snapshot?.teams ?? {
      connected: false,
      tenantName: null,
      tenantId: null,
      installedAt: null,
    },
    vercel: snapshot?.vercel ?? {
      connected: false,
      accountName: null,
      accountEmail: null,
      scope: null,
      capabilities: null,
      expiresAt: null,
      installedAt: null,
    },
    github: snapshot?.github ?? {
      connected: false,
      provider: "github",
      displayName: null,
      host: null,
      organizationId: null,
      projectId: null,
      scopes: [],
      status: "disconnected",
      lastValidatedAt: null,
      lastValidationError: null,
      connectedBy: null,
      expiresAt: null,
      allowedResources: {},
    },
    posthog: snapshot?.posthog ?? {
      connected: false,
      status: "disconnected",
      connectedUser: null,
      organizationId: null,
      organizationName: null,
      projectId: null,
      projectName: null,
      lastValidationError: null,
      availableProjects: [],
    },
    notion: snapshot?.notion ?? {
      connected: false,
      workspaceName: null,
      workspaceIcon: null,
    },
  };
}

export async function fetchIntegrationsStatus(): Promise<IntegrationsStatusSnapshot> {
  return normalizeIntegrationsStatusSnapshot(
    await window.collabute.integrations.getAllStatuses()
  );
}

export function useIntegrationsStatus() {
  return useQuery({
    queryKey: integrationsStatusKeys.snapshot(),
    queryFn: fetchIntegrationsStatus,
    select: normalizeIntegrationsStatusSnapshot,
    staleTime: 15 * 1000,
    gcTime: 15 * 60 * 1000, // 15 minutes
    refetchInterval: 15 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}
