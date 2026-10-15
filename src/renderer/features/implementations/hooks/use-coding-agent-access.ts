import { useMemo } from "react";
import {
  CODING_AGENT_PROVIDERS,
  type CodingAgentProvider,
  type IntegrationSettings,
} from "@shared/types";
import { mapCodingAgentProviders } from "@shared/lib/implementation";
import {
  useIntegrationSettings,
  useMyPermissions,
} from "@renderer/features/settings/hooks/use-org-settings";

export function normalizeAccessRole(
  value: string | null | undefined
): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
}

export const DEFAULT_CODING_AGENT_ALLOWED_ROLES = ["admin", "owner"] as const;

function roleIsAllowed(
  allowedRoles: readonly string[],
  role: string | null
): boolean {
  const normalizedRole = normalizeAccessRole(role);
  if (!normalizedRole) return false;
  return allowedRoles.some(
    (allowed) => normalizeAccessRole(allowed) === normalizedRole
  );
}

export function canUseCodingAgentSetting(
  settings: IntegrationSettings | undefined,
  role: string | null
): boolean {
  if (!settings) {
    return roleIsAllowed(DEFAULT_CODING_AGENT_ALLOWED_ROLES, role);
  }
  if (!settings.enabled) return false;
  if (!settings.allowedRoles.length) return true;
  return roleIsAllowed(settings.allowedRoles, role);
}

/** Which coding agents this role may use, from the org's settings rows. */
export function codingAgentAccess(
  settings: IntegrationSettings[],
  role: string | null
): Record<CodingAgentProvider, boolean> {
  return mapCodingAgentProviders((provider) =>
    canUseCodingAgentSetting(
      settings.find(
        (item) => item.integrationType.trim().toLowerCase() === provider
      ),
      role
    )
  );
}

export function useCanUseCodingAgent() {
  const settingsQuery = useIntegrationSettings();
  const permissionsQuery = useMyPermissions();
  const isLoading = settingsQuery.isLoading || permissionsQuery.isLoading;
  const accessFailed = settingsQuery.isError || permissionsQuery.isError;

  return useMemo(() => {
    if (isLoading || accessFailed) {
      return {
        canUseAny: false,
        canUse: mapCodingAgentProviders(() => false),
        isLoading,
      };
    }

    const canUse = codingAgentAccess(
      settingsQuery.data ?? [],
      permissionsQuery.data?.role ?? null
    );

    return {
      canUseAny: CODING_AGENT_PROVIDERS.some((provider) => canUse[provider]),
      canUse,
      isLoading: false,
    };
  }, [
    accessFailed,
    isLoading,
    permissionsQuery.data?.role,
    settingsQuery.data,
  ]);
}
