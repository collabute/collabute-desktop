import { useEffect } from "react";
import {
  type QueryClient,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { IntegrationsStatusSnapshot } from "@shared/types";
import { DISCONNECTED_LINEAR_STATUS } from "@shared/lib/linear-connector-status";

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
    linear: snapshot?.linear ?? DISCONNECTED_LINEAR_STATUS,
    slack: snapshot?.slack ?? {
      connected: false,
      workspaceName: null,
      workspaceId: null,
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

export const INTEGRATIONS_STATUS_LIVE_POLL_MS = 15 * 1000;
export const INTEGRATIONS_STATUS_PASSIVE_STALE_MS = 15 * 1000;

export type IntegrationsStatusMode = {
  /**
   * `true` for screens that show live connection state (Integrations and
   * Agents settings): refetch every 15s while mounted. `false` for
   * always-mounted consumers like the chat @mention list: no timer, rely on
   * the connect/disconnect flows invalidating `integrationsStatusKeys`, plus
   * a refetch when the user comes back to the app and the data is 15s old.
   */
  poll: boolean;
};

/** Settings screens that display live integration status. */
export const LIVE_INTEGRATIONS_STATUS: IntegrationsStatusMode = { poll: true };
/** Always-mounted consumers that only need to know what's connected. */
export const PASSIVE_INTEGRATIONS_STATUS: IntegrationsStatusMode = {
  poll: false,
};

/**
 * Query options per mode. Both modes share one query key, so a mounted
 * settings screen polls the same cache entry the chat input reads.
 */
export function getIntegrationsStatusQueryOptions({
  poll,
}: IntegrationsStatusMode) {
  return {
    queryKey: integrationsStatusKeys.snapshot(),
    queryFn: fetchIntegrationsStatus,
    select: normalizeIntegrationsStatusSnapshot,
    staleTime: poll
      ? INTEGRATIONS_STATUS_LIVE_POLL_MS
      : INTEGRATIONS_STATUS_PASSIVE_STALE_MS,
    gcTime: 15 * 60 * 1000, // 15 minutes
    refetchInterval: poll ? INTEGRATIONS_STATUS_LIVE_POLL_MS : (false as const),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  };
}

/**
 * Refetches the snapshot when it's older than the passive stale time (or was
 * invalidated). Reuses a fetch already in flight instead of restarting it.
 */
export function refetchIntegrationsStatusIfStale(
  queryClient: QueryClient
): Promise<void> {
  const queryKey = integrationsStatusKeys.snapshot();
  const query = queryClient.getQueryCache().find({ queryKey, exact: true });
  if (query && !query.isStaleByTime(INTEGRATIONS_STATUS_PASSIVE_STALE_MS)) {
    return Promise.resolve();
  }
  return queryClient.refetchQueries(
    { queryKey, exact: true, type: "active" },
    { cancelRefetch: false }
  );
}

/**
 * React Query's refetchOnWindowFocus only follows `visibilitychange`, which
 * Electron fires on minimize/restore but not when the user switches back to
 * the app. Passive consumers have no timer, so they also listen to the
 * window's own `focus` event.
 */
function useRefetchIntegrationsStatusOnWindowFocus(enabled: boolean) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const onFocus = () => {
      void refetchIntegrationsStatusIfStale(queryClient);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [enabled, queryClient]);
}

/**
 * Defaults to live polling (the settings screens). Always-mounted consumers
 * must pass `PASSIVE_INTEGRATIONS_STATUS`.
 */
export function useIntegrationsStatus(
  mode: IntegrationsStatusMode = LIVE_INTEGRATIONS_STATUS
) {
  useRefetchIntegrationsStatusOnWindowFocus(!mode.poll);
  return useQuery(getIntegrationsStatusQueryOptions(mode));
}
