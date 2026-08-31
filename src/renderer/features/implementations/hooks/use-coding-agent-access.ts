import { useMemo } from "react";
import type { IntegrationSettings } from "@shared/types";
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

export function useCanUseCodingAgent() {
  const settingsQuery = useIntegrationSettings();
  const permissionsQuery = useMyPermissions();
  const isLoading = settingsQuery.isLoading || permissionsQuery.isLoading;
  const accessFailed = settingsQuery.isError || permissionsQuery.isError;

  return useMemo(() => {
    if (isLoading) {
      return {
        canUse: false,
        canUseCursor: false,
        canUseTembo: false,
        isLoading: true,
      };
    }

    if (accessFailed) {
      return {
        canUse: false,
        canUseCursor: false,
        canUseTembo: false,
        isLoading: false,
      };
    }

    const role = permissionsQuery.data?.role ?? null;
    const settings = settingsQuery.data ?? [];
    const cursor = settings.find(
      (item) => item.integrationType.trim().toLowerCase() === "cursor"
    );
    const tembo = settings.find(
      (item) => item.integrationType.trim().toLowerCase() === "tembo"
    );
    const canUseCursor = canUseCodingAgentSetting(cursor, role);
    const canUseTembo = canUseCodingAgentSetting(tembo, role);

    return {
      canUse: canUseCursor || canUseTembo,
      canUseCursor,
      canUseTembo,
      isLoading: false,
    };
  }, [
    accessFailed,
    isLoading,
    permissionsQuery.data?.role,
    settingsQuery.data,
  ]);
}
