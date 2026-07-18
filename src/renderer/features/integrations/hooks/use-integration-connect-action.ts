import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ConnectPromptArtifactData } from "@renderer/features/chat/components/types";
import {
  inferRequiredAction,
  normalizeIntegrationProvider,
  type CanonicalIntegrationProvider,
} from "@renderer/features/integrations/lib/integration-requirements";
import { integrationsStatusKeys } from "./use-integrations-status";

interface IntegrationConnectActionOptions {
  onOpenSettings?: (provider?: CanonicalIntegrationProvider | null) => void;
}

interface IntegrationConnectActionInput {
  provider: string;
  data?: ConnectPromptArtifactData;
  resume?: () => Promise<void> | void;
}

function getConnectionError(result: unknown, fallback: string): string | null {
  if (result && typeof result === "object") {
    const record = result as Record<string, unknown>;
    if (record.success === false) {
      return typeof record.error === "string" && record.error.trim()
        ? record.error
        : fallback;
    }
  }
  return null;
}

function isPendingConnection(result: unknown): boolean {
  return Boolean(
    result &&
      typeof result === "object" &&
      (result as Record<string, unknown>).pending === true
  );
}

export function useIntegrationConnectAction({
  onOpenSettings,
}: IntegrationConnectActionOptions = {}) {
  const queryClient = useQueryClient();
  const [connectingProvider, setConnectingProvider] =
    useState<CanonicalIntegrationProvider | null>(null);

  const invalidateIntegrationQueries = useCallback(
    async (provider: CanonicalIntegrationProvider) => {
      await Promise.allSettled([
        queryClient.invalidateQueries({
          queryKey: integrationsStatusKeys.snapshot(),
        }),
        queryClient.invalidateQueries({ queryKey: [provider] }),
        queryClient.invalidateQueries({ queryKey: ["google"] }),
        queryClient.invalidateQueries({ queryKey: ["google_calendar"] }),
        queryClient.invalidateQueries({ queryKey: ["google-calendar"] }),
        queryClient.invalidateQueries({ queryKey: ["outlook"] }),
        queryClient.invalidateQueries({ queryKey: ["outlook_calendar"] }),
        queryClient.invalidateQueries({ queryKey: ["outlook-calendar"] }),
        queryClient.invalidateQueries({ queryKey: ["linear"] }),
        queryClient.invalidateQueries({ queryKey: ["jira"] }),
        queryClient.invalidateQueries({ queryKey: ["slack"] }),
        queryClient.invalidateQueries({ queryKey: ["teams"] }),
        queryClient.invalidateQueries({ queryKey: ["vercel"] }),
        queryClient.invalidateQueries({ queryKey: ["github"] }),
        queryClient.invalidateQueries({ queryKey: ["posthog"] }),
        queryClient.invalidateQueries({ queryKey: ["notion"] }),
        queryClient.invalidateQueries({ queryKey: ["mcp-provider-integrations"] }),
      ]);
    },
    [queryClient]
  );

  const connect = useCallback(
    async ({ provider, data, resume }: IntegrationConnectActionInput) => {
      const normalizedProvider = normalizeIntegrationProvider(provider);
      const action = data ? inferRequiredAction(data) : "connect";

      if (
        !normalizedProvider ||
        action === "ask_admin" ||
        action === "upgrade" ||
        action === "resolve_conflict" ||
        action === "open_settings" ||
        action === "select_default_team" ||
        action === "select_default_project"
      ) {
        onOpenSettings?.(normalizedProvider);
        return;
      }

      setConnectingProvider(normalizedProvider);
      try {
        let result: unknown;

        switch (normalizedProvider) {
          case "google_calendar":
            result = await window.collabute.googleCalendar.connect();
            break;
          case "outlook_calendar":
            result = await window.collabute.outlookCalendar.connect();
            break;
          case "linear":
            result = await window.collabute.linear.connect();
            break;
          case "jira":
            result = await window.collabute.jira.connect();
            break;
          case "slack":
            result = await window.collabute.slack.connect();
            break;
          case "microsoft_teams":
            result = await window.collabute.teams.connect();
            break;
          case "vercel":
            result = await window.collabute.vercel.connect();
            break;
          case "posthog":
            result = await window.collabute.posthogMcp.connect();
            break;
          case "notion":
            result = await window.collabute.notion.connect();
            break;
          case "github":
            onOpenSettings?.(normalizedProvider);
            return;
        }

        const error = getConnectionError(
          result,
          `Failed to connect ${data?.integrationName ?? normalizedProvider}`
        );
        if (error) {
          throw new Error(error);
        }

        if (isPendingConnection(result)) {
          return;
        }

        await invalidateIntegrationQueries(normalizedProvider);
        await resume?.();
      } finally {
        setConnectingProvider(null);
      }
    },
    [invalidateIntegrationQueries, onOpenSettings]
  );

  return {
    connect,
    connectingProvider,
  };
}
