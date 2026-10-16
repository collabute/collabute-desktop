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
    caldav: snapshot?.caldav ?? {
      connected: false,
      accountCount: 0,
      needsReauth: false,
    },
    calendly: snapshot?.calendly ?? { connected: false },
    calcom: snapshot?.calcom ?? { connected: false },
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
    imessage: snapshot?.imessage ?? {
      connected: false,
      enabled: false,
      status: "disabled",
      phoneNumber: null,
      appleIdEmail: null,
      deviceName: null,
      lastSeenAt: null,
      verifiedAt: null,
      settings: {
        meetingPrepEnabled: true,
        followUpsEnabled: true,
        afterMeetingAnnouncementsEnabled: true,
        quietHoursEnabled: false,
        quietHoursStart: "18:00",
        quietHoursEnd: "08:00",
        timezone: null,
        tone: "funny",
      },
      error: null,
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
