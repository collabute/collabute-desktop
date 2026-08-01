import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { OrgSettings, ActivityLogEntry } from "@shared/types";

export const ORG_QUERY_KEYS = {
  orgSettings: ["org", "settings"] as const,
  orgPermissions: ["org", "permissions"] as const,
  orgActivityLog: ["org", "activity"] as const,
  orgIntegrationSettings: ["org", "integrations"] as const,
};

/**
 * Hook to get and manage organization settings
 */
export function useOrgSettings() {
  return useQuery({
    queryKey: ORG_QUERY_KEYS.orgSettings,
    queryFn: async (): Promise<OrgSettings | null> => {
      return window.collabute.org.getSettings();
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 30 * 60 * 1000,
  });
}

/**
 * Hook to update organization settings
 */
export function useUpdateOrgSettings() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (updates: Partial<OrgSettings>): Promise<OrgSettings> => {
      return window.collabute.org.updateSettings(updates);
    },
    onSuccess: (settings) => {
      queryClient.setQueryData(ORG_QUERY_KEYS.orgSettings, settings);
    },
  });
}

/**
 * Hook to get current user's permissions
 */
export function useMyPermissions() {
  return useQuery({
    queryKey: ORG_QUERY_KEYS.orgPermissions,
    queryFn: async () => {
      return window.collabute.org.getMyPermissions();
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 30 * 60 * 1000,
  });
}

/**
 * Hook to get organization activity log
 */
export function useActivityLog(options?: {
  limit?: number;
  offset?: number;
  resourceType?: string;
}) {
  return useQuery({
    queryKey: [...ORG_QUERY_KEYS.orgActivityLog, options],
    queryFn: async (): Promise<ActivityLogEntry[]> => {
      return window.collabute.org.getActivityLog(options);
    },
    staleTime: 60 * 1000, // 1 minute
    gcTime: 5 * 60 * 1000,
  });
}

/**
 * Hook to get integration settings
 */
export function useIntegrationSettings() {
  return useQuery({
    queryKey: ORG_QUERY_KEYS.orgIntegrationSettings,
    queryFn: async () => {
      return window.collabute.org.listIntegrationSettings();
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 30 * 60 * 1000,
  });
}

/**
 * Hook to update integration settings (allowedRoles, enabled, config)
 */
export function useUpdateIntegrationSettings() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      integrationType,
      updates,
    }: {
      integrationType: string;
      updates: {
        enabled?: boolean;
        allowedRoles?: string[];
        config?: Record<string, unknown>;
      };
    }) => {
      return window.collabute.org.updateIntegrationSettings(
        integrationType,
        updates
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ORG_QUERY_KEYS.orgIntegrationSettings,
      });
    },
  });
}
