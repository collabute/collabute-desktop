import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { t } from "@renderer/lib/i18n";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  IntegrationManageDialog,
  IntegrationProviderLogo,
  type IntegrationCategoryConfig,
} from "@renderer/features/integrations/components";
import {
  useConnectMcpConnector,
  useDisconnectMcpConnector,
  useMcpConnectors,
} from "@renderer/features/integrations/hooks/use-mcp-connector-queries";
import {
  applyMcpConnectorCallback,
  registerMcpConnectorCallbackView,
  takeHeldMcpConnectorFailure,
} from "@renderer/features/integrations/lib/mcp-connector-callback";
import {
  mcpConnectorLogo,
  mcpConnectorSubtitle,
  mcpConnectorTileStatus,
} from "@renderer/features/integrations/lib/mcp-connector-tile";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { INTEGRATION_EVENTS } from "@renderer/lib/analytics/events";
import { cleanIpcErrorMessage } from "@renderer/lib/ipc-error";
import type { McpConnectorCallbackResult, McpConnectorStatus } from "@shared/types";

type ProviderTile = IntegrationCategoryConfig["providers"][number];

/** Stop showing "connecting" if the browser flow never reports back. */
const BROWSER_FLOW_TIMEOUT_MS = 3 * 60 * 1000;

interface UseMcpConnectorTilesOptions {
  onError: (message: string | null) => void;
}

/**
 * Cards for the gateway's per-user MCP connectors (Linear today). The list
 * comes from GET /api/mcp-connectors, so a provider the gateway enables
 * (Slack next) shows up without a desktop change.
 */
export function useMcpConnectorTiles({
  onError,
}: UseMcpConnectorTilesOptions): {
  tiles: ProviderTile[];
  dialog: ReactNode;
  loadError: string | null;
} {
  const queryClient = useQueryClient();
  const connectorsQuery = useMcpConnectors();
  const connectors = connectorsQuery.data ?? [];
  const connect = useConnectMcpConnector();
  const disconnect = useDisconnectMcpConnector();
  const [awaitingBrowser, setAwaitingBrowser] = useState<Set<string>>(
    () => new Set()
  );
  const [manageProvider, setManageProvider] = useState<string | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const stopAwaiting = (provider: string) =>
    setAwaitingBrowser((current) => {
      if (!current.has(provider)) return current;
      const next = new Set(current);
      next.delete(provider);
      return next;
    });

  // The deep link from the gateway's OAuth callback. A reported success only
  // counts once the connector list shows it (applyMcpConnectorCallback).
  useEffect(() => {
    let active = true;
    const release = registerMcpConnectorCallbackView();
    const handle = (result: McpConnectorCallbackResult) => {
      void applyMcpConnectorCallback(queryClient, result).then((outcome) => {
        if (!active || outcome.kind === "unconfirmed") return;
        stopAwaiting(result.provider);
        if (outcome.kind === "connected") {
          onError(null);
          trackEvent(INTEGRATION_EVENTS.COMPLETED_SETUP, {
            integrationType: result.provider,
          });
        } else {
          onError(outcome.message);
          trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
            integrationType: result.provider,
            errorMessage: result.errorCode ?? undefined,
          });
        }
      });
    };
    const unsubscribe = window.collabute.mcpConnectors.onCallback(handle);
    // A failure that arrived while no connector screen was open.
    const held = takeHeldMcpConnectorFailure();
    if (held) handle(held);
    return () => {
      active = false;
      unsubscribe();
      release();
    };
  }, [onError, queryClient]);

  // A refetch (e.g. on window focus) can show the connection before the deep
  // link arrives, or instead of it when the link never reaches the app.
  useEffect(() => {
    for (const connector of connectors) {
      if (connector.status === "connected") stopAwaiting(connector.provider);
    }
  }, [connectors]);

  useEffect(() => {
    if (awaitingBrowser.size === 0) return;
    const timeout = window.setTimeout(
      () => setAwaitingBrowser(new Set()),
      BROWSER_FLOW_TIMEOUT_MS
    );
    return () => window.clearTimeout(timeout);
  }, [awaitingBrowser]);

  const startConnect = (connector: McpConnectorStatus) => {
    onError(null);
    setManageProvider(null);
    trackEvent(INTEGRATION_EVENTS.STARTED_AUTH, {
      integrationType: connector.provider,
    });
    connect.mutate(connector.provider, {
      onSuccess: () =>
        setAwaitingBrowser((current) =>
          new Set(current).add(connector.provider)
        ),
      onError: (error) =>
        onError(
          cleanIpcErrorMessage(error) ||
            t("Failed to connect {provider}", {
              provider: connector.displayName,
            })
        ),
    });
  };

  const startDisconnect = (connector: McpConnectorStatus) => {
    setDialogError(null);
    disconnect.mutate(connector.provider, {
      onSuccess: () => setManageProvider(null),
      onError: (error) =>
        setDialogError(
          cleanIpcErrorMessage(error) ||
            t("Failed to disconnect {provider}", {
              provider: connector.displayName,
            })
        ),
    });
  };

  const openManage = (provider: string) => {
    setDialogError(null);
    setManageProvider(provider);
  };

  const tiles: ProviderTile[] = connectors.map((connector) => ({
    id: `mcp-${connector.provider}`,
    name: connector.displayName,
    description: t("Let Flow read and act in {provider} for you", {
      provider: connector.displayName,
    }),
    subtitle: mcpConnectorSubtitle(connector),
    logo: (
      <IntegrationProviderLogo
        src={mcpConnectorLogo(connector.provider)}
        alt={connector.displayName}
      />
    ),
    status: mcpConnectorTileStatus(connector, {
      connecting:
        awaitingBrowser.has(connector.provider) ||
        (connect.isPending && connect.variables === connector.provider),
      disconnecting:
        disconnect.isPending && disconnect.variables === connector.provider,
    }),
    onConnect: () => startConnect(connector),
    onManage: () => openManage(connector.provider),
    // A broken connection opens the dialog, which offers Reconnect and Disconnect.
    onReconnect: () => openManage(connector.provider),
  }));

  const managed = connectors.find(
    (connector) => connector.provider === manageProvider
  );
  const dialog = managed ? (
    <IntegrationManageDialog
      open
      onOpenChange={(open) => !open && setManageProvider(null)}
      title={managed.displayName}
      logo={
        <IntegrationProviderLogo
          src={mcpConnectorLogo(managed.provider)}
          alt={managed.displayName}
          className="mb-0 mt-0 h-8 w-8"
        />
      }
      feedback={
        dialogError ? (
          <InlineNotice tone="error">{dialogError}</InlineNotice>
        ) : null
      }
    >
      <div className="space-y-4">
        {managed.status === "error" ? (
          <InlineNotice tone="warning">
            {t(
              "{provider} stopped working for Flow. Reconnect to keep using it.",
              { provider: managed.displayName }
            )}
          </InlineNotice>
        ) : mcpConnectorSubtitle(managed) ? (
          <p className="text-xs text-muted-foreground">
            {mcpConnectorSubtitle(managed)}
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          {t(
            "Flow can read and update {provider} for you, and asks before it changes anything. This connection is personal to you.",
            { provider: managed.displayName }
          )}
        </p>
        {managed.status === "error" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => startConnect(managed)}
            disabled={connect.isPending}
          >
            {t("Reconnect")}
          </Button>
        ) : null}
        <div className="flex items-center justify-between gap-3 pt-2">
          <span className="text-xs font-medium text-muted-foreground">
            {t("Danger zone")}
          </span>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => startDisconnect(managed)}
            disabled={disconnect.isPending}
            className="shrink-0 border border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {disconnect.isPending ? t("Disconnecting…") : t("Disconnect")}
          </Button>
        </div>
      </div>
    </IntegrationManageDialog>
  ) : null;

  const loadError =
    connectorsQuery.isError && !connectorsQuery.data
      ? t("Couldn't load connectors. Check your connection and try again.")
      : null;

  return { tiles, dialog, loadError };
}
