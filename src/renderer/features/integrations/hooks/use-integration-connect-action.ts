import { t } from "@renderer/lib/i18n";
import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ConnectPromptArtifactData } from "@renderer/features/chat/components/types";
import {
  inferRequiredAction,
  normalizeIntegrationProvider,
  type CanonicalIntegrationProvider,
} from "@renderer/features/integrations/lib/integration-requirements";
import { calendarKeys } from "@renderer/hooks/query-keys";
import { integrationsStatusKeys } from "./use-integrations-status";
import { caldavKeys } from "./use-caldav-queries";
import { mcpConnectorKeys } from "./use-mcp-connector-queries";
import { describeMcpConnectorError } from "@renderer/features/integrations/lib/mcp-connector-errors";
import {
  confirmMcpConnectorConnected,
  registerMcpConnectorCallbackView,
  isMcpConnectorConnected,
} from "@renderer/features/integrations/lib/mcp-connector-callback";

interface IntegrationConnectActionOptions {
  onOpenSettings?: (provider?: CanonicalIntegrationProvider | null) => void;
}

interface IntegrationConnectActionInput {
  provider: string;
  data?: ConnectPromptArtifactData;
  resume?: () => Promise<void> | void;
  /** When set, select this PostHog project instead of opening settings. */
  projectId?: string;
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

function waitForPendingConnection(
  provider: CanonicalIntegrationProvider
): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(
        new Error(t("Connection timed out. Finish connecting, then try again."))
      );
    }, 120_000);

    const unsubs: Array<() => void> = [];
    let settled = false;
    const cleanup = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      for (const unsub of unsubs) unsub();
    };
    const succeed = () => {
      if (settled) return;
      cleanup();
      resolve();
    };
    const fail = (message: string) => {
      if (settled) return;
      cleanup();
      reject(new Error(message));
    };

    if (provider === "outlook_calendar") {
      unsubs.push(
        window.collabute.outlookCalendar.onCallback((result) => {
          if (result.success) succeed();
          else fail(result.error ?? "Outlook connection failed");
        })
      );
    }

    if (provider === "google_calendar") {
      unsubs.push(
        window.collabute.googleCalendar.onCallback((result) => {
          if (result.success) succeed();
          else fail(result.error ?? "Google Calendar connection failed");
        })
      );
    }

    if (provider === "calendly" || provider === "calcom") {
      const label = provider === "calendly" ? "Calendly" : "Cal.com";
      unsubs.push(
        window.collabute[provider].onCallback((result) => {
          if (result.success) succeed();
          else fail(result.error ?? `${label} connection failed`);
        })
      );
    }

    if (provider === "linear") {
      unsubs.push(registerMcpConnectorCallbackView());
      unsubs.push(
        window.collabute.mcpConnectors.onCallback((result) => {
          if (result.provider !== "linear") return;
          if (!result.success) {
            fail(describeMcpConnectorError("Linear", result.errorCode));
            return;
          }
          // A success link can be crafted; trust the connector list instead.
          void confirmMcpConnectorConnected("linear").then((connected) => {
            if (connected) succeed();
          });
        })
      );
    }

    unsubs.push(
      window.collabute.integrations.onCallback((data) => {
        if (normalizeIntegrationProvider(data.provider) !== provider) return;
        if (data.success) succeed();
        else fail(data.error ?? "Connection failed");
      })
    );

    const poll = window.setInterval(() => {
      void (async () => {
        try {
          if (provider === "outlook_calendar") {
            const status = await window.collabute.outlookCalendar.getStatus();
            if (status.connected) succeed();
          }
          if (provider === "google_calendar") {
            const status = await window.collabute.googleCalendar.getStatus();
            if (status.connected) succeed();
          }
          if (provider === "calendly" || provider === "calcom") {
            const status = await window.collabute[provider].getStatus();
            if (status.connected) succeed();
          }
          if (provider === "linear") {
            const connectors = await window.collabute.mcpConnectors.list();
            if (isMcpConnectorConnected(connectors, "linear")) succeed();
          }
        } catch {
          // keep waiting for the callback
        }
      })();
    }, 2000);
    unsubs.push(() => window.clearInterval(poll));
  });
}

/**
 * Starts the browser sign-in for a provider and resolves once it is
 * connected. Shared by chat connect cards and the voice agent's notch.
 */
export async function connectIntegrationProvider(
  provider: CanonicalIntegrationProvider,
  name?: string
): Promise<void> {
  let result: unknown;

  switch (provider) {
    case "google_calendar":
      result = await window.collabute.googleCalendar.connect();
      break;
    case "outlook_calendar":
      result = await window.collabute.outlookCalendar.connect();
      break;
    case "calendly":
      result = await window.collabute.calendly.connect();
      break;
    case "calcom":
      result = await window.collabute.calcom.connect();
      break;
    case "linear":
      // Remote MCP connector: the browser flow ends on a deep link.
      await window.collabute.mcpConnectors.connect("linear");
      result = { success: true, pending: true };
      break;
    case "slack":
      result = await window.collabute.slack.connect();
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
      result = await window.collabute.githubMcp.connect();
      break;
  }

  const error = getConnectionError(
    result,
    t("Failed to connect {name}", {
      name: name ?? provider,
    })
  );
  if (error) {
    throw new Error(error);
  }

  if (isPendingConnection(result)) {
    await waitForPendingConnection(provider);
  }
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
        queryClient.invalidateQueries({ queryKey: caldavKeys.all }),
        queryClient.invalidateQueries({ queryKey: ["calendly"] }),
        queryClient.invalidateQueries({ queryKey: ["calcom"] }),
        queryClient.invalidateQueries({ queryKey: calendarKeys.all }),
        queryClient.invalidateQueries({ queryKey: ["linear"] }),
        queryClient.invalidateQueries({ queryKey: ["slack"] }),
        queryClient.invalidateQueries({ queryKey: mcpConnectorKeys.all }),
        queryClient.invalidateQueries({ queryKey: ["vercel"] }),
        queryClient.invalidateQueries({ queryKey: ["github"] }),
        queryClient.invalidateQueries({ queryKey: ["posthog"] }),
        queryClient.invalidateQueries({ queryKey: ["notion"] }),
        queryClient.invalidateQueries({
          queryKey: ["mcp-provider-integrations"],
        }),
      ]);
    },
    [queryClient]
  );

  const selectPosthogProject = useCallback(
    async (projectId: string, resume?: () => Promise<void> | void) => {
      setConnectingProvider("posthog");
      try {
        await window.collabute.posthogMcp.selectProject(projectId);
        await invalidateIntegrationQueries("posthog");
        await resume?.();
      } finally {
        setConnectingProvider(null);
      }
    },
    [invalidateIntegrationQueries]
  );

  const connect = useCallback(
    async ({
      provider,
      data,
      resume,
      projectId,
    }: IntegrationConnectActionInput) => {
      // Flow's own browsers connect through their own flows, then the
      // request runs again.
      if (provider === "chrome_extension") {
        const result = await window.collabute.flowChrome.connect();
        if (result.status !== "connected") {
          throw new Error(
            result.status === "failed" ? result.error : t("Connect Chrome was closed.")
          );
        }
        await resume?.();
        return;
      }
      if (provider === "cloud_browser") {
        const result = await window.collabute.cloudBrowser.connect();
        if (result.status !== "connected") {
          throw new Error(
            result.status === "failed" ? result.error : t("Connect sites was closed.")
          );
        }
        await resume?.();
        return;
      }

      const normalizedProvider = normalizeIntegrationProvider(provider);
      const action = data ? inferRequiredAction(data) : "connect";

      // CalDAV needs an app-specific password, which only the Settings
      // dialog collects; there is no one-click browser flow to start here.
      if (
        !normalizedProvider ||
        normalizedProvider === "caldav_calendar" ||
        action === "ask_admin" ||
        action === "upgrade" ||
        action === "resolve_conflict" ||
        action === "open_settings"
      ) {
        onOpenSettings?.(normalizedProvider);
        return;
      }

      if (
        (action === "select_default_project" || action === "select_project") &&
        normalizedProvider !== "posthog"
      ) {
        onOpenSettings?.(normalizedProvider);
        return;
      }

      if (
        (action === "select_project" || action === "select_default_project") &&
        normalizedProvider === "posthog"
      ) {
        const explicitProjectId =
          projectId?.trim() ||
          (typeof data?.setup?.missingScope === "string" &&
          /^[0-9]+$/.test(data.setup.missingScope)
            ? data.setup.missingScope
            : undefined);

        if (explicitProjectId) {
          await selectPosthogProject(explicitProjectId, resume);
          return;
        }

        const listed =
          data?.availableProjects && data.availableProjects.length > 0
            ? data.availableProjects
            : await window.collabute.posthogMcp.getProjects().catch(() => []);

        if (listed.length === 1) {
          await selectPosthogProject(listed[0].id, resume);
          return;
        }

        // Multiple projects without an explicit pick — caller should show picker.
        // Fall back to settings only when we cannot list projects at all.
        if (listed.length === 0) {
          onOpenSettings?.(normalizedProvider);
        }
        return;
      }

      setConnectingProvider(normalizedProvider);
      try {
        await connectIntegrationProvider(
          normalizedProvider,
          data?.integrationName
        );

        await invalidateIntegrationQueries(normalizedProvider);
        await resume?.();
      } finally {
        setConnectingProvider(null);
      }
    },
    [invalidateIntegrationQueries, onOpenSettings, selectPosthogProject]
  );

  return {
    connect,
    selectPosthogProject,
    connectingProvider,
  };
}
