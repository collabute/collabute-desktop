import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon, LinerIcon } from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@renderer/lib/utils";
import { getIntlLocale, t, translateServerLabel } from "@renderer/lib/i18n";
import { Badge } from "@renderer/components/ui/badge";
import {
  CodingAgentConnectDialog,
  IntegrationManageDialog,
  IntegrationProviderLogo,
  IntegrationsBentoView,
  type IntegrationCategoryConfig,
} from "@renderer/features/integrations/components";
import type { IntegrationTileStatus } from "@renderer/features/integrations/components/types";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import {
  useConnectVercel,
  useDisconnectVercel,
} from "@renderer/features/integrations/hooks/use-vercel-queries";
import { cleanIpcErrorMessage } from "@renderer/lib/ipc-error";
import { getSubscriptionGateFromCode } from "@renderer/lib/subscription-gate";
import { openPaywall, showPaywallForError } from "@renderer/features/paywall";
import { getPremiumIntegrationAccess } from "@renderer/features/integrations/lib/premium-integration-access";
import {
  useConnectNotion,
  useDisconnectNotion,
} from "@renderer/features/integrations/hooks/use-notion-queries";
import {
  useConnectSlack,
  useDisconnectSlack,
} from "@renderer/features/integrations/hooks/use-slack-queries";
import {
  useConnectGithubMcp,
  useDisconnectGithubMcp,
  useConnectPosthogMcp,
  useDisconnectPosthogMcp,
  usePosthogMcpProjects,
  useSelectPosthogMcpProject,
} from "@renderer/features/integrations/hooks/use-mcp-provider-queries";
import {
  useMyPermissions,
  useIntegrationSettings,
  useUpdateIntegrationSettings,
} from "@renderer/features/settings/hooks/use-org-settings";
import { useCodingAgentConnections } from "@renderer/features/integrations/hooks/use-coding-agent-queries";
import { useGranolaStatus } from "@renderer/features/integrations/hooks/use-granola-queries";
import { GranolaImportDialog } from "@renderer/features/integrations/components/granola-import-dialog";
import {
  formatGranolaTileSubtitle,
  isGranolaJobActive,
} from "@renderer/features/integrations/lib/granola-import-state";
import {
  useIntegrationsStatus,
  integrationsStatusKeys,
} from "@renderer/features/integrations/hooks/use-integrations-status";
import { useBillingEntitlement } from "@renderer/features/settings/hooks/use-billing-queries";
import { Switch } from "@renderer/components/ui/switch";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { INTEGRATION_EVENTS, SLACK_EVENTS } from "@renderer/lib/analytics/events";
import { getBillingTierLabel, getDefaultPaidTier } from "@shared/lib/billing";
import {
  CODING_AGENT_SETUP,
  codingAgentLabel,
  isCodingAgentProvider,
  mapCodingAgentProviders,
} from "@shared/lib/implementation";
import {
  CODING_AGENT_PROVIDERS,
  type CodingAgentProvider,
  type SettingsTabId,
} from "@shared/types";
import {
  FlowChromeLogo,
  flowChromeStateLabel,
  useFlowChromeConnect,
  useFlowChromeStatus,
  useTrackFlowChromePromptShown,
} from "@renderer/features/flow-chrome";
import { DEFAULT_CODING_AGENT_ALLOWED_ROLES } from "@renderer/features/implementations/hooks/use-coding-agent-access";
import { RepositoryDefaultsSettings } from "./repository-defaults";
import { useCalendarProviderTiles } from "./calendars/use-calendar-provider-tiles";
import { useMcpConnectorTiles } from "./use-mcp-connector-tiles";

const CODING_AGENT_TILES: Record<
  CodingAgentProvider,
  { description: string }
> = {
  cursor: {
    description: t(
      "Launch Cloud Agents with a BYO API key. Billed on your Cursor account."
    ),
  },
  tembo: {
    description: t(
      "Launch Tembo tasks with a BYO API key. Billed on your Tembo account."
    ),
  },
  devin: {
    description: t(
      "Launch Devin sessions with a service-user API key. Billed on your Devin account."
    ),
  },
};
const ORG_ROLES = ["member", "pm", "admin", "owner"] as const;
const ORG_ROLE_LABELS: Record<(typeof ORG_ROLES)[number], string> = {
  member: t("Member"),
  pm: t("PM"),
  admin: t("Admin"),
  owner: t("Owner"),
};
const SHOW_GITHUB_INTEGRATION = true;

function formatRelativeTimestamp(timestamp: string | null): string | null {
  if (!timestamp) return null;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;

  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return t("just now");
  if (diffMins < 60) return t("{count}m ago", { count: diffMins });
  if (diffHours < 24) return t("{count}h ago", { count: diffHours });
  if (diffDays < 7) return t("{count}d ago", { count: diffDays });

  return date.toLocaleDateString(getIntlLocale());
}

function formatOutlookConnectionError(error?: string): string {
  if (error === "calendar_not_accessible") {
    return t(
      "This Microsoft account has no accessible Outlook calendar. Reconnect with the account that owns the calendar."
    );
  }

  return error ?? t("{provider} connection failed", { provider: "Outlook" });
}

/** Who can use this integration — shown only to admins when connected */
function IntegrationAccessControl({
  integrationType,
  isConnected,
  canConfigure,
}: {
  integrationType:
    | "slack"
    | "vercel"
    | "github"
    | "posthog"
    | CodingAgentProvider;
  isConnected: boolean;
  canConfigure: boolean;
}) {
  const { data: settingsList } = useIntegrationSettings();
  const updateSettings = useUpdateIntegrationSettings();
  const [updateError, setUpdateError] = useState<string | null>(null);
  const settings = settingsList?.find(
    (s) => s.integrationType === integrationType
  );
  // Coding agents without a settings row are admin/owner only (the gateway
  // and useCanUseCodingAgent agree); other integrations default to everyone.
  const allowedRoles =
    settings?.allowedRoles ??
    (isCodingAgentProvider(integrationType)
      ? [...DEFAULT_CODING_AGENT_ALLOWED_ROLES]
      : ["member", "admin", "owner"]);

  if (!isConnected || !canConfigure) return null;

  const handleToggle = (role: string, checked: boolean) => {
    setUpdateError(null);
    const next = checked
      ? [...new Set([...allowedRoles, role])]
      : allowedRoles.filter((r) => r !== role);
    updateSettings.mutate(
      { integrationType, updates: { allowedRoles: next } },
      {
        onSuccess: () => setUpdateError(null),
        onError: (e) =>
          setUpdateError(
            e instanceof Error ? e.message : t("Failed to update")
          ),
      }
    );
  };

  return (
    <div className="py-1">
      <label className="mb-2 block text-xs font-medium text-muted-foreground">
        {t("Who can use")}
      </label>
      <div className="flex flex-wrap gap-4">
        {ORG_ROLES.map((role) => (
          <label
            key={role}
            className="flex items-center gap-2 text-xs cursor-pointer"
          >
            <Switch
              checked={allowedRoles.includes(role)}
              onCheckedChange={(checked) => handleToggle(role, checked)}
              disabled={updateSettings.isPending}
            />
            <span>{ORG_ROLE_LABELS[role]}</span>
          </label>
        ))}
      </div>
      {updateError ? (
        <InlineNotice tone="error" className="mt-3">
          {updateError}
        </InlineNotice>
      ) : null}
    </div>
  );
}

function codingAgentSubtitle(status: {
  displayName: string | null;
  isDefault: boolean;
}): string | undefined {
  const account = status.displayName?.trim() || null;
  if (status.isDefault) {
    return account
      ? t("Default agent · {account}", { account })
      : t("Default agent");
  }
  return account ?? undefined;
}

function pendingTileStatus(
  isConnecting: boolean,
  isDisconnecting: boolean
): IntegrationTileStatus {
  return {
    kind: "pending",
    action: isDisconnecting ? "disconnect" : "connect",
  };
}

interface IntegrationsSettingsProps {
  onOpenBilling?: () => void;
  onOpenTab?: (tab: SettingsTabId) => void;
}

export function IntegrationsSettings({
  onOpenBilling: _onOpenBilling,
  onOpenTab,
}: IntegrationsSettingsProps) {
  type IntegrationType =
    | "google"
    | "outlook"
    | "vercel"
    | "slack"
    | "github"
    | "posthog"
    | "notion"
    | CodingAgentProvider;

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const slackOAuthErrorRef = useRef<string | null>(null);
  const [dialogFeedback, setDialogFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);
  const [providerDialog, setProviderDialog] =
    useState<CodingAgentProvider | null>(null);
  // Snapshotted on open so the title doesn't flip once the new key saves.
  const [replacingCodingAgentKey, setReplacingCodingAgentKey] = useState(false);
  const [confirmingAgentDisconnect, setConfirmingAgentDisconnect] =
    useState<CodingAgentProvider | null>(null);
  const [manageDialog, setManageDialog] = useState<IntegrationType | null>(
    null
  );
  const [granolaDialogOpen, setGranolaDialogOpen] = useState(false);
  const granolaStatusQuery = useGranolaStatus();

  const handleIntegrationError = useCallback(
    (
      error: unknown,
      fallback: string,
      source?: string,
      scope: "page" | "dialog" = "page"
    ) => {
      if (showPaywallForError(error, source)) return;

      const message =
        error instanceof Error
          ? cleanIpcErrorMessage(error)
          : typeof error === "string" && error.trim()
            ? error
            : fallback;

      if (scope === "dialog") {
        setDialogFeedback({ tone: "error", message });
      } else {
        setErrorMessage(message);
      }
    },
    []
  );

  useEffect(() => {
    setDialogFeedback(null);
    setConfirmingAgentDisconnect(null);
  }, [manageDialog]);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [isDisconnectingGoogle, setIsDisconnectingGoogle] = useState(false);
  const [isConnectingOutlook, setIsConnectingOutlook] = useState(false);
  const [isDisconnectingOutlook, setIsDisconnectingOutlook] = useState(false);
  const [optimisticallyConnectedGoogle, setOptimisticallyConnectedGoogle] =
    useState<{ email?: string } | null>(null);
  const [optimisticallyConnectedOutlook, setOptimisticallyConnectedOutlook] =
    useState<{ email?: string } | null>(null);
  const [optimisticallyDisconnected, setOptimisticallyDisconnected] = useState<
    Partial<Record<IntegrationType, boolean>>
  >({});
  const queryClient = useQueryClient();

  const { data: integrationsStatus, isLoading: integrationsLoading } =
    useIntegrationsStatus();
  const {
    tiles: mcpConnectorTiles,
    dialog: mcpConnectorDialog,
    loadError: mcpConnectorsLoadError,
  } = useMcpConnectorTiles({ onError: setErrorMessage });
  const flowChrome = useFlowChromeStatus();
  const flowChromeConnection = useFlowChromeConnect(
    "settings",
    flowChrome.state
  );
  useTrackFlowChromePromptShown(
    "settings",
    flowChrome.loaded && flowChrome.state !== "connected"
  );
  const {
    statuses: codingAgentStatusesFromApi,
    statusLoading: codingAgentStatusLoading,
    checkFailed: codingAgentCheckFailed,
    retryStatus: retryCodingAgentStatus,
    connect: connectCodingAgent,
    disconnect: disconnectCodingAgent,
  } = useCodingAgentConnections();

  /** Invalidate the snapshot cache — React Query refetchOnWindowFocus handles the rest */
  const invalidateIntegrationsStatus = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: integrationsStatusKeys.snapshot(),
    });
  }, [queryClient]);

  const {
    calendarTiles: caldavCalendarTiles,
    schedulingTiles,
    dialogs: calendarProviderDialogs,
  } = useCalendarProviderTiles({
    snapshot: {
      caldav: integrationsStatus?.caldav ?? {
        connected: false,
        accountCount: 0,
        needsReauth: false,
      },
      calendly: integrationsStatus?.calendly ?? { connected: false },
      calcom: integrationsStatus?.calcom ?? { connected: false },
    },
    onError: setErrorMessage,
    onChanged: invalidateIntegrationsStatus,
  });

  const googleStatusFromApi = integrationsStatus?.google ?? {
    connected: false,
  };
  const outlookStatusFromApi = integrationsStatus?.outlook ?? {
    connected: false,
  };
  const vercelStatusFromApi = integrationsStatus?.vercel ?? {
    connected: false,
    accountName: null,
    accountEmail: null,
    scope: null,
    expiresAt: null,
    installedAt: null,
  };
  const slackStatusFromApi = integrationsStatus?.slack ?? {
    connected: false,
    workspaceName: null,
    workspaceId: null,
    installedAt: null,
  };
  const githubStatusFromApi = integrationsStatus?.github ?? {
    connected: false,
    provider: "github" as const,
    displayName: null,
    host: null,
    organizationId: null,
    projectId: null,
    scopes: [],
    status: "disconnected" as const,
    lastValidatedAt: null,
    lastValidationError: null,
    connectedBy: null,
    expiresAt: null,
    allowedResources: {},
  };
  const posthogStatusFromApi = integrationsStatus?.posthog ?? {
    connected: false,
    status: "disconnected" as const,
    connectedUser: null,
    organizationId: null,
    organizationName: null,
    projectId: null,
    projectName: null,
    lastValidationError: null,
    availableProjects: [],
  };
  const notionStatusFromApi = integrationsStatus?.notion ?? {
    connected: false,
    workspaceName: null,
    workspaceIcon: null,
  };
  const googleStatus = optimisticallyDisconnected.google
    ? { ...googleStatusFromApi, connected: false, email: undefined }
    : googleStatusFromApi.connected
      ? googleStatusFromApi
      : optimisticallyConnectedGoogle
        ? { connected: true, email: optimisticallyConnectedGoogle.email }
        : googleStatusFromApi;
  const outlookStatus = optimisticallyDisconnected.outlook
    ? { ...outlookStatusFromApi, connected: false, email: undefined }
    : outlookStatusFromApi.connected
      ? outlookStatusFromApi
      : optimisticallyConnectedOutlook
        ? { connected: true, email: optimisticallyConnectedOutlook.email }
        : outlookStatusFromApi;
  const vercelStatus = optimisticallyDisconnected.vercel
    ? {
        ...vercelStatusFromApi,
        connected: false,
        accountEmail: null,
        accountName: null,
      }
    : vercelStatusFromApi;
  const slackStatus = optimisticallyDisconnected.slack
    ? {
        ...slackStatusFromApi,
        connected: false,
        workspaceName: null,
        workspaceId: null,
      }
    : slackStatusFromApi;
  const posthogStatus = optimisticallyDisconnected.posthog
    ? {
        ...posthogStatusFromApi,
        connected: false,
        status: "disconnected" as const,
        projectId: null,
        projectName: null,
      }
    : posthogStatusFromApi;
  const notionStatus = optimisticallyDisconnected.notion
    ? {
        ...notionStatusFromApi,
        connected: false,
        workspaceName: null,
      }
    : notionStatusFromApi;
  const githubStatus = optimisticallyDisconnected.github
    ? {
        ...githubStatusFromApi,
        connected: false,
        status: "disconnected" as const,
        displayName: null,
      }
    : githubStatusFromApi;
  const codingAgentStatuses = mapCodingAgentProviders((provider) =>
    optimisticallyDisconnected[provider]
      ? {
          ...codingAgentStatusesFromApi[provider],
          connected: false,
          displayName: null,
          isDefault: false,
        }
      : codingAgentStatusesFromApi[provider]
  );

  const clearOptimisticDisconnect = useCallback(
    (integration: IntegrationType) => {
      setOptimisticallyDisconnected((current) => {
        if (!current[integration]) return current;
        const next = { ...current };
        delete next[integration];
        return next;
      });
    },
    []
  );

  const startOptimisticDisconnect = useCallback(
    (integration: IntegrationType) => {
      setOptimisticallyDisconnected((current) => ({
        ...current,
        [integration]: true,
      }));
    },
    []
  );

  const connectVercel = useConnectVercel();
  const disconnectVercel = useDisconnectVercel();
  const [isConnectingVercel, setIsConnectingVercel] = useState(false);

  // Slack integration
  const connectSlack = useConnectSlack();
  const disconnectSlack = useDisconnectSlack();
  const [isConnectingSlack, setIsConnectingSlack] = useState(false);

  const connectGithubMcp = useConnectGithubMcp();
  const disconnectGithubMcp = useDisconnectGithubMcp();
  const [isConnectingGithub, setIsConnectingGithub] = useState(false);
  const connectPosthogMcp = useConnectPosthogMcp();
  const disconnectPosthogMcp = useDisconnectPosthogMcp();

  // Notion integration (per-user)
  const connectNotion = useConnectNotion();
  const disconnectNotion = useDisconnectNotion();
  const [isConnectingNotion, setIsConnectingNotion] = useState(false);

  // Org integrations (Slack, Vercel, GitHub) — only admins/owners can connect/configure
  const { data: permissions } = useMyPermissions();
  const canConnectOrgIntegrations =
    permissions?.role === "admin" || permissions?.role === "owner";
  const canConfigureOrgIntegrations =
    permissions?.permissions?.includes("integration:configure") ??
    canConnectOrgIntegrations;
  const {
    data: posthogProjects,
    isLoading: posthogProjectsLoading,
    isError: posthogProjectsError,
    refetch: refetchPosthogProjects,
  } = usePosthogMcpProjects(
    manageDialog === "posthog" &&
      posthogStatus.connected &&
      canConfigureOrgIntegrations
  );
  const selectPosthogProject = useSelectPosthogMcpProject();
  const posthogConnectDisabledReason = t("Ask your admin to connect");
  const {
    data: entitlement,
    isLoading: entitlementLoading,
    isError: entitlementError,
  } = useBillingEntitlement();
  const premiumIntegrationAccess = getPremiumIntegrationAccess({
    isLoading: entitlementLoading,
    isError: entitlementError,
    canUsePremiumIntegrations: entitlement?.gates.canUsePremiumIntegrations,
  });
  const canUsePremiumIntegrations = premiumIntegrationAccess === "allowed";
  const requiredIntegrationTier = entitlement
    ? entitlement.currentTier === "starter"
      ? getDefaultPaidTier(entitlement.requiredTier)
      : entitlement.requiredTier
    : "teams";
  const requiredIntegrationTierLabel = getBillingTierLabel(
    requiredIntegrationTier
  );
  const premiumDisabledReason = t(
    "Upgrade to {plan} to unlock premium connectors",
    { plan: requiredIntegrationTierLabel }
  );
  const premiumUnavailableReason = t(
    "Your plan could not be verified. Check your connection and try again."
  );
  const openIntegrationPaywall = () =>
    openPaywall({
      reason: "PREMIUM_FEATURE_REQUIRES_PAID_PLAN",
      requiredTier: requiredIntegrationTier,
      variant: "upgrade",
      source: "integrations-settings",
    });
  const vercelExpiresAgo = formatRelativeTimestamp(vercelStatus.expiresAt);

  useEffect(() => {
    if (!googleStatusFromApi.connected) clearOptimisticDisconnect("google");
    if (!outlookStatusFromApi.connected) clearOptimisticDisconnect("outlook");
    if (!vercelStatusFromApi.connected) clearOptimisticDisconnect("vercel");
    if (!slackStatusFromApi.connected) clearOptimisticDisconnect("slack");
    if (!githubStatusFromApi.connected) clearOptimisticDisconnect("github");
    if (!posthogStatusFromApi.connected) clearOptimisticDisconnect("posthog");
    if (!notionStatusFromApi.connected) clearOptimisticDisconnect("notion");
    for (const provider of CODING_AGENT_PROVIDERS) {
      if (!codingAgentStatusesFromApi[provider].connected) {
        clearOptimisticDisconnect(provider);
      }
    }
  }, [
    clearOptimisticDisconnect,
    googleStatusFromApi.connected,
    outlookStatusFromApi.connected,
    githubStatusFromApi.connected,
    notionStatusFromApi.connected,
    posthogStatusFromApi.connected,
    slackStatusFromApi.connected,
    vercelStatusFromApi.connected,
    codingAgentStatusesFromApi,
  ]);

  useEffect(() => {
    if (googleStatusFromApi.connected) {
      setOptimisticallyConnectedGoogle(null);
    }
  }, [googleStatusFromApi.connected]);

  useEffect(() => {
    if (outlookStatusFromApi.connected) {
      setOptimisticallyConnectedOutlook(null);
    }
  }, [outlookStatusFromApi.connected]);

  useEffect(() => {
    const unsubscribe = window.collabute.googleCalendar.onCallback((result) => {
      if (!result.success) {
        setOptimisticallyConnectedGoogle(null);
        setErrorMessage(result.error ?? t("Connection failed"));
      } else {
        setOptimisticallyConnectedGoogle({ email: result.email });
        setErrorMessage(null);
      }
      setIsConnectingGoogle(false);
      void invalidateIntegrationsStatus();
    });

    return () => {
      unsubscribe();
    };
  }, [invalidateIntegrationsStatus]);

  useEffect(() => {
    const unsubscribe = window.collabute.outlookCalendar.onCallback(
      (result) => {
        if (!result.success) {
          setOptimisticallyConnectedOutlook(null);
          setErrorMessage(formatOutlookConnectionError(result.error));
        } else {
          setOptimisticallyConnectedOutlook({ email: result.email });
          setErrorMessage(null);
        }
        setIsConnectingOutlook(false);
        void invalidateIntegrationsStatus();
      }
    );

    return () => {
      unsubscribe();
    };
  }, [invalidateIntegrationsStatus]);

  useEffect(() => {
    const unsubscribe = window.collabute.slack.onCallback((result) => {
      if (!result.success) {
        const message =
          result.error ??
          t("{provider} could not be connected. Please try again.", {
            provider: "Slack",
          });
        slackOAuthErrorRef.current = message;
        setErrorMessage(message);
      } else {
        slackOAuthErrorRef.current = null;
        setErrorMessage(null);
      }
      setIsConnectingSlack(false);
      void invalidateIntegrationsStatus();
    });

    return () => {
      unsubscribe();
    };
  }, [invalidateIntegrationsStatus]);

  useEffect(() => {
    const unsubscribe = window.collabute.notion.onCallback((result) => {
      if (!result.success) {
        setErrorMessage(
          result.error ??
            t("{provider} connection failed", { provider: "Notion" })
        );
      } else {
        setErrorMessage(null);
      }
      setIsConnectingNotion(false);
      void invalidateIntegrationsStatus();
    });

    return () => {
      unsubscribe();
    };
  }, [invalidateIntegrationsStatus]);

  useEffect(() => {
    const unsubscribe = window.collabute.integrations.onCallback((result) => {
      if (result.provider !== "vercel") return;

      if (!result.success) {
        setErrorMessage(
          result.error ?? t("{provider} linking failed", { provider: "Vercel" })
        );
      }

      setIsConnectingVercel(false);
      void invalidateIntegrationsStatus();
    });

    return () => {
      unsubscribe();
    };
  }, [invalidateIntegrationsStatus]);

  const handleConnect = async () => {
    clearOptimisticDisconnect("google");
    setOptimisticallyConnectedGoogle(null);
    setIsConnectingGoogle(true);
    setErrorMessage(null);
    trackEvent(INTEGRATION_EVENTS.STARTED_AUTH, {
      integrationType: "google_calendar",
    });

    try {
      const result = await window.collabute.googleCalendar.connect();
      if (result.success) {
        setOptimisticallyConnectedGoogle({ email: result.email });
        trackEvent(INTEGRATION_EVENTS.CONNECTED_GOOGLE_CALENDAR, {
          email: result.email,
        });
        trackEvent(INTEGRATION_EVENTS.COMPLETED_SETUP, {
          integrationType: "google_calendar",
        });
      } else {
        setOptimisticallyConnectedGoogle(null);
        setErrorMessage(result.error ?? t("Failed to connect"));
        trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
          integrationType: "google_calendar",
          errorMessage: result.error,
        });
      }
    } catch (error) {
      setOptimisticallyConnectedGoogle(null);
      console.error("[Integrations] Error connecting:", error);
      setErrorMessage(
        t("Failed to connect {provider}", { provider: "Google" })
      );
      trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
        integrationType: "google_calendar",
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setIsConnectingGoogle(false);
      void invalidateIntegrationsStatus();
    }
  };

  const handleDisconnect = async () => {
    setOptimisticallyConnectedGoogle(null);
    startOptimisticDisconnect("google");
    setIsDisconnectingGoogle(true);
    setErrorMessage(null);

    try {
      const result = await window.collabute.googleCalendar.disconnect();
      if (result.success) {
        void invalidateIntegrationsStatus();
      } else {
        clearOptimisticDisconnect("google");
        setErrorMessage(t("Failed to disconnect"));
      }
    } catch (error) {
      clearOptimisticDisconnect("google");
      console.error("[Integrations] Error disconnecting:", error);
      setErrorMessage(t("Failed to disconnect"));
    } finally {
      setIsDisconnectingGoogle(false);
    }
  };

  const handleConnectOutlook = async () => {
    clearOptimisticDisconnect("outlook");
    setOptimisticallyConnectedOutlook(null);
    setIsConnectingOutlook(true);
    setErrorMessage(null);
    let waitingForCallback = false;
    trackEvent(INTEGRATION_EVENTS.STARTED_AUTH, {
      integrationType: "outlook_calendar",
    });

    try {
      const result = await window.collabute.outlookCalendar.connect();
      if (result.success && result.pending) {
        waitingForCallback = true;
        return;
      }

      if (result.success) {
        setOptimisticallyConnectedOutlook({ email: result.email });
        trackEvent(INTEGRATION_EVENTS.COMPLETED_SETUP, {
          integrationType: "outlook_calendar",
        });
      } else {
        setOptimisticallyConnectedOutlook(null);
        setErrorMessage(
          result.error ??
            t("Failed to connect {provider}", { provider: "Outlook" })
        );
        trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
          integrationType: "outlook_calendar",
          errorMessage: result.error,
        });
      }
    } catch (error) {
      setOptimisticallyConnectedOutlook(null);
      console.error("[Integrations] Error connecting Outlook:", error);
      setErrorMessage(
        t("Failed to connect {provider}", { provider: "Outlook" })
      );
      trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
        integrationType: "outlook_calendar",
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    } finally {
      if (!waitingForCallback) {
        setIsConnectingOutlook(false);
        void invalidateIntegrationsStatus();
      }
    }
  };

  const handleDisconnectOutlook = async () => {
    setOptimisticallyConnectedOutlook(null);
    startOptimisticDisconnect("outlook");
    setIsDisconnectingOutlook(true);
    setErrorMessage(null);

    try {
      const result = await window.collabute.outlookCalendar.disconnect();
      if (result.success) {
        void invalidateIntegrationsStatus();
      } else {
        clearOptimisticDisconnect("outlook");
        setErrorMessage(
          t("Failed to disconnect {provider}", { provider: "Outlook" })
        );
      }
    } catch (error) {
      clearOptimisticDisconnect("outlook");
      console.error("[Integrations] Error disconnecting Outlook:", error);
      setErrorMessage(
        t("Failed to disconnect {provider}", { provider: "Outlook" })
      );
    } finally {
      setIsDisconnectingOutlook(false);
    }
  };

  const handleConnectGithub = () => {
    clearOptimisticDisconnect("github");
    setErrorMessage(null);
    trackEvent(INTEGRATION_EVENTS.CLICKED_CONNECT, {
      integrationType: "github",
    });
    setIsConnectingGithub(true);
    connectGithubMcp.mutate(undefined, {
      onSuccess: (result) => {
        if (result.success) {
          void invalidateIntegrationsStatus();
        } else {
          handleIntegrationError(
            result.error,
            t("Failed to connect {provider}", { provider: "GitHub" }),
            "github-connect"
          );
        }
      },
      onError: (err) =>
        handleIntegrationError(
          err,
          t("Failed to connect {provider}", { provider: "GitHub" }),
          "github-connect"
        ),
      onSettled: () => setIsConnectingGithub(false),
    });
  };

  const handleDisconnectGithub = () => {
    startOptimisticDisconnect("github");
    disconnectGithubMcp.mutate(undefined, {
      onSuccess: () => {
        setManageDialog(null);
        void invalidateIntegrationsStatus();
      },
      onError: () => {
        clearOptimisticDisconnect("github");
      },
    });
  };

  const handleConnectCodingAgent = async (
    provider: CodingAgentProvider,
    input: { apiKey: string; displayName?: string; isDefault?: boolean }
  ) => {
    clearOptimisticDisconnect(provider);
    setErrorMessage(null);
    await connectCodingAgent[provider].mutateAsync(input);
    setProviderDialog(null);
  };

  const openCodingAgentDialog = (
    provider: CodingAgentProvider,
    replacing = false
  ) => {
    setReplacingCodingAgentKey(replacing);
    setProviderDialog(provider);
  };

  const handleDisconnectCodingAgent = (provider: CodingAgentProvider) => {
    setDialogFeedback(null);
    startOptimisticDisconnect(provider);
    disconnectCodingAgent[provider].mutate(undefined, {
      onSuccess: () => setManageDialog(null),
      onError: (error) => {
        clearOptimisticDisconnect(provider);
        setConfirmingAgentDisconnect(null);
        handleIntegrationError(
          error,
          t("Couldn't disconnect {provider}", {
            provider: codingAgentLabel(provider),
          }),
          undefined,
          "dialog"
        );
      },
    });
  };

  const handleConnectVercel = () => {
    clearOptimisticDisconnect("vercel");
    setErrorMessage(null);
    trackEvent(INTEGRATION_EVENTS.CLICKED_CONNECT, {
      integrationType: "vercel",
    });
    trackEvent(INTEGRATION_EVENTS.STARTED_AUTH, {
      integrationType: "vercel",
    });
    setIsConnectingVercel(true);
    connectVercel.mutate(undefined, {
      onSuccess: (result) => {
        if (result.success) {
          void invalidateIntegrationsStatus();
        } else {
          handleIntegrationError(
            result.error,
            t("Failed to connect {provider}", { provider: "Vercel" }),
            "vercel-connect"
          );
        }
      },
      onError: (err) =>
        handleIntegrationError(
          err,
          t("Failed to connect {provider}", { provider: "Vercel" }),
          "vercel-connect"
        ),
      onSettled: () => setIsConnectingVercel(false),
    });
  };

  const handleDisconnectVercel = () => {
    startOptimisticDisconnect("vercel");
    disconnectVercel.mutate(undefined, {
      onSuccess: () => {
        setManageDialog(null);
        void invalidateIntegrationsStatus();
      },
      onError: () => {
        clearOptimisticDisconnect("vercel");
      },
    });
  };

  const handleConnectSlack = () => {
    clearOptimisticDisconnect("slack");
    slackOAuthErrorRef.current = null;
    setErrorMessage(null);
    trackEvent(INTEGRATION_EVENTS.CLICKED_CONNECT, {
      integrationType: "slack",
    });
    trackEvent(INTEGRATION_EVENTS.STARTED_AUTH, {
      integrationType: "slack",
    });
    setIsConnectingSlack(true);
    connectSlack.mutate(undefined, {
      onSuccess: () => {
        void invalidateIntegrationsStatus();
      },
      onError: (err) => {
        if (slackOAuthErrorRef.current) {
          setErrorMessage(slackOAuthErrorRef.current);
          return;
        }
        handleIntegrationError(
          err,
          t("Failed to connect {provider}", { provider: "Slack" }),
          "slack-connect"
        );
      },
      onSettled: () => setIsConnectingSlack(false),
    });
  };

  const handleDisconnectSlack = () => {
    startOptimisticDisconnect("slack");
    trackEvent(SLACK_EVENTS.DISCONNECTED, {});
    disconnectSlack.mutate(undefined, {
      onSuccess: () => {
        setManageDialog(null);
        void invalidateIntegrationsStatus();
      },
      onError: () => {
        clearOptimisticDisconnect("slack");
      },
    });
  };

  const handleConnectPosthog = () => {
    clearOptimisticDisconnect("posthog");
    setErrorMessage(null);
    connectPosthogMcp.mutate(undefined, {
      onSuccess: (result) => {
        if (result.success) {
          void invalidateIntegrationsStatus();
        } else {
          setErrorMessage(
            result.error ??
              t("Failed to connect {provider}", { provider: "PostHog" })
          );
        }
      },
      onError: (error) =>
        setErrorMessage(
          error instanceof Error
            ? error.message
            : t("Failed to connect {provider}", { provider: "PostHog" })
        ),
    });
  };

  const handleDisconnectPosthog = () => {
    startOptimisticDisconnect("posthog");
    disconnectPosthogMcp.mutate(undefined, {
      onSuccess: () => {
        setManageDialog(null);
        void invalidateIntegrationsStatus();
      },
      onError: () => clearOptimisticDisconnect("posthog"),
    });
  };

  const handleConnectNotion = () => {
    clearOptimisticDisconnect("notion");
    setErrorMessage(null);
    trackEvent(INTEGRATION_EVENTS.CLICKED_CONNECT, {
      integrationType: "notion",
    });
    trackEvent(INTEGRATION_EVENTS.STARTED_AUTH, {
      integrationType: "notion",
    });
    setIsConnectingNotion(true);
    connectNotion.mutate(undefined, {
      onSuccess: () => {
        void invalidateIntegrationsStatus();
      },
      onError: (err) =>
        setErrorMessage(
          err instanceof Error
            ? err.message
            : t("Failed to connect {provider}", { provider: "Notion" })
        ),
      onSettled: () => setIsConnectingNotion(false),
    });
  };

  const handleDisconnectNotion = () => {
    startOptimisticDisconnect("notion");
    disconnectNotion.mutate(undefined, {
      onSuccess: () => {
        setManageDialog(null);
        void invalidateIntegrationsStatus();
      },
      onError: () => clearOptimisticDisconnect("notion"),
    });
  };

  const googleTileStatus = (): IntegrationTileStatus => {
    if (isConnectingGoogle || isDisconnectingGoogle) {
      return pendingTileStatus(isConnectingGoogle, isDisconnectingGoogle);
    }
    if (googleStatus.needsReauth) return { kind: "needs_reauth" };
    if (googleStatus.connected) return { kind: "connected" };
    return { kind: "disconnected" };
  };

  const outlookTileStatus = (): IntegrationTileStatus => {
    if (isConnectingOutlook || isDisconnectingOutlook) {
      return pendingTileStatus(isConnectingOutlook, isDisconnectingOutlook);
    }
    if (outlookStatus.needsReauth) return { kind: "needs_reauth" };
    if (outlookStatus.connected) return { kind: "connected" };
    return { kind: "disconnected" };
  };

  const vercelTileStatus = (): IntegrationTileStatus => {
    if (isConnectingVercel || disconnectVercel.isPending) {
      return pendingTileStatus(
        isConnectingVercel,
        disconnectVercel.isPending && Boolean(optimisticallyDisconnected.vercel)
      );
    }
    if (vercelStatus.connected) return { kind: "connected" };
    if (premiumIntegrationAccess === "loading") {
      return { kind: "pending", action: "connect" };
    }
    if (premiumIntegrationAccess === "unavailable") {
      return { kind: "disabled", reason: premiumUnavailableReason };
    }
    if (!canUsePremiumIntegrations) {
      return {
        kind: "disabled",
        reason: premiumDisabledReason,
        onUpgrade: openIntegrationPaywall,
      };
    }
    if (!canConnectOrgIntegrations) {
      return { kind: "disabled", reason: t("Ask your admin to connect") };
    }
    return { kind: "disconnected" };
  };

  const githubTileStatus = (): IntegrationTileStatus => {
    if (isConnectingGithub || disconnectGithubMcp.isPending) {
      return pendingTileStatus(
        isConnectingGithub,
        disconnectGithubMcp.isPending &&
          Boolean(optimisticallyDisconnected.github)
      );
    }
    if (githubStatus.connected) return { kind: "connected" };
    if (!canConnectOrgIntegrations) {
      return { kind: "disabled", reason: t("Ask your admin to connect") };
    }
    return { kind: "disconnected" };
  };

  const codingAgentTileStatus = (
    provider: CodingAgentProvider
  ): IntegrationTileStatus => {
    const status = codingAgentStatuses[provider];
    const connecting = connectCodingAgent[provider].isPending;
    const disconnecting = disconnectCodingAgent[provider].isPending;
    if (connecting || disconnecting) {
      return pendingTileStatus(connecting, disconnecting);
    }
    // Still checking: "Connect" here would flash before a connected answer.
    if (codingAgentStatusLoading[provider]) {
      return { kind: "pending", action: "connect" };
    }
    if (status.connected) return { kind: "connected" };
    // A failed check is not "not connected"; offering Connect would ask
    // the user to replace a key that may be fine.
    if (codingAgentCheckFailed[provider]) {
      return {
        kind: "needs_reauth",
        label: t("Couldn't check the connection"),
        actionLabel: t("Retry"),
      };
    }
    if (!canConnectOrgIntegrations) {
      return { kind: "disabled", reason: t("Ask your admin to connect") };
    }
    if (status.lastError) {
      return {
        kind: "needs_reauth",
        label: t("Needs attention · {error}", { error: status.lastError }),
        actionLabel: t("Replace key"),
      };
    }
    return { kind: "disconnected" };
  };

  const codingAgentTileRecover = (provider: CodingAgentProvider) => {
    if (codingAgentCheckFailed[provider]) {
      retryCodingAgentStatus(provider);
      return;
    }
    openCodingAgentDialog(provider, true);
  };

  const slackTileStatus = (): IntegrationTileStatus => {
    if (isConnectingSlack || disconnectSlack.isPending) {
      return pendingTileStatus(
        isConnectingSlack,
        disconnectSlack.isPending && Boolean(optimisticallyDisconnected.slack)
      );
    }
    if (slackStatus.connected) return { kind: "connected" };
    if (premiumIntegrationAccess === "loading") {
      return { kind: "pending", action: "connect" };
    }
    if (premiumIntegrationAccess === "unavailable") {
      return { kind: "disabled", reason: premiumUnavailableReason };
    }
    if (!canUsePremiumIntegrations) {
      return {
        kind: "disabled",
        reason: premiumDisabledReason,
        onUpgrade: openIntegrationPaywall,
      };
    }
    if (!canConnectOrgIntegrations) {
      return { kind: "disabled", reason: t("Ask your admin to connect") };
    }
    return { kind: "disconnected" };
  };

  const posthogTileStatus = (): IntegrationTileStatus => {
    if (connectPosthogMcp.isPending || disconnectPosthogMcp.isPending) {
      return pendingTileStatus(
        connectPosthogMcp.isPending,
        disconnectPosthogMcp.isPending &&
          Boolean(optimisticallyDisconnected.posthog)
      );
    }
    if (posthogStatus.connected) return { kind: "connected" };
    if (!canConnectOrgIntegrations) {
      return { kind: "disabled", reason: posthogConnectDisabledReason };
    }
    return { kind: "disconnected" };
  };

  // Notion is a per-user connection — no org-admin gate.
  const notionTileStatus = (): IntegrationTileStatus => {
    if (isConnectingNotion || disconnectNotion.isPending) {
      return pendingTileStatus(
        isConnectingNotion,
        disconnectNotion.isPending && Boolean(optimisticallyDisconnected.notion)
      );
    }
    if (notionStatus.connected) return { kind: "connected" };
    return { kind: "disconnected" };
  };

  const granolaTileStatus = (): IntegrationTileStatus => {
    const status = granolaStatusQuery.data;
    if (status?.connected && isGranolaJobActive(status.latestJob)) {
      return { kind: "pending", action: "connect" };
    }
    if (status?.connected) return { kind: "connected" };
    if (entitlementLoading) {
      return { kind: "pending", action: "connect" };
    }
    if (entitlementError) {
      return { kind: "disabled", reason: premiumUnavailableReason };
    }
    if (!entitlement?.gates.canUseAI) {
      const gate = getSubscriptionGateFromCode(
        entitlement?.gates.reason,
        entitlement?.requiredTier
      );
      return {
        kind: "disabled",
        reason: t("Upgrade to import notes into the company brain"),
        onUpgrade: () =>
          openPaywall({
            reason: gate?.reason ?? "FREE_QUOTA_EXCEEDED",
            requiredTier: gate?.requiredTier ?? requiredIntegrationTier,
            variant: gate?.variant ?? "upgrade",
            source: "granola-import",
          }),
      };
    }
    return { kind: "disconnected" };
  };

  // Flow in Chrome: Connected, Chrome closed (paired, Chrome isn't running)
  // or Not connected, which is also what a failed status read shows.
  const flowChromeTileStatus = (): IntegrationTileStatus => {
    if (flowChromeConnection.connecting) {
      return { kind: "pending", action: "connect" };
    }
    if (flowChrome.state === "connected") return { kind: "connected" };
    if (flowChrome.state === "chrome-closed") {
      return {
        kind: "needs_reauth",
        label: flowChromeStateLabel("chrome-closed"),
        actionLabel: t("Reconnect"),
      };
    }
    return { kind: "disconnected" };
  };

  const integrationCategories: IntegrationCategoryConfig[] = [
    {
      id: "calendars",
      title: t("Calendars"),
      providers: [
        {
          id: "google",
          name: "Google Calendar",
          description: t("Read upcoming calendar events for reminders"),
          subtitle: googleStatus.email ?? undefined,
          logo: (
            <IntegrationProviderLogo
              src="/google-calendar-logo.png"
              alt="Google Calendar"
            />
          ),
          status: googleTileStatus(),
          onConnect: handleConnect,
          onManage: () => setManageDialog("google"),
          onReconnect: handleConnect,
        },
        {
          id: "outlook",
          name: "Outlook Calendar",
          description: t("Read and write Outlook calendar events"),
          subtitle: outlookStatus.email ?? undefined,
          logo: (
            <IntegrationProviderLogo
              src="/Microsoft_Outlook-Logo.wine-4240596842.png"
              alt="Outlook Calendar"
            />
          ),
          status: outlookTileStatus(),
          onConnect: handleConnectOutlook,
          onManage: () => setManageDialog("outlook"),
          onReconnect: handleConnectOutlook,
        },
        ...caldavCalendarTiles,
      ],
    },
    {
      id: "scheduling",
      title: t("Scheduling"),
      description: t(
        "Adds booking details — invitee answers, event type — to your meetings. Works with or without a connected calendar."
      ),
      providers: schedulingTiles,
    },
    {
      id: "browser",
      title: t("Browser"),
      description: t(
        "Flow can do things on websites in your own Chrome, where you're already signed in."
      ),
      providers: [
        {
          id: "flow-chrome",
          name: t("Chrome extension"),
          description: flowChromeConnection.connecting
            ? t("Add Flow to Chrome, then press Let Flow work on websites.")
            : flowChromeStateLabel(flowChrome.state),
          logo: <FlowChromeLogo />,
          status: flowChromeTileStatus(),
          onConnect: () => void flowChromeConnection.connect(),
          onReconnect: () => void flowChromeConnection.connect(),
          onManage: onOpenTab ? () => onOpenTab("browsers") : undefined,
        },
      ],
    },
    ...(mcpConnectorTiles.length > 0
      ? [
          {
            id: "flow-connectors",
            title: t("Flow connectors"),
            description: t(
              "Apps Flow can work in for you. Each connection is personal to you."
            ),
            providers: mcpConnectorTiles,
          },
        ]
      : []),
    {
      id: "infrastructure",
      title: t("Infrastructure"),
      providers: [
        {
          id: "vercel",
          name: "Vercel",
          description: t("Bring deployment context into your meetings"),
          subtitle: vercelStatus.accountEmail ?? undefined,
          logo: <IntegrationProviderLogo src="/vercel-logo.svg" alt="Vercel" />,
          status: vercelTileStatus(),
          onConnect: handleConnectVercel,
          onManage: () => setManageDialog("vercel"),
        },
        ...(SHOW_GITHUB_INTEGRATION
          ? [
              {
                id: "github",
                name: "GitHub",
                description: t(
                  "Read repos, issues, PRs, and Actions from the Collabute GitHub App"
                ),
                subtitle: githubStatus.displayName ?? undefined,
                logo: (
                  <IntegrationProviderLogo
                    src="/github-invertocat-black.png"
                    alt="GitHub"
                  />
                ),
                status: githubTileStatus(),
                onConnect: handleConnectGithub,
                onManage: () => setManageDialog("github"),
              },
            ]
          : []),
      ],
    },
    {
      id: "coding-agents",
      title: t("Coding agents"),
      providers: CODING_AGENT_PROVIDERS.map((provider) => ({
        id: provider,
        name: codingAgentLabel(provider),
        description: CODING_AGENT_TILES[provider].description,
        subtitle: codingAgentSubtitle(codingAgentStatuses[provider]),
        logo: (
          <IntegrationProviderLogo
            src={CODING_AGENT_SETUP[provider].logoSrc}
            alt={codingAgentLabel(provider)}
            fill
          />
        ),
        status: codingAgentTileStatus(provider),
        onConnect: () => openCodingAgentDialog(provider),
        onManage: () => setManageDialog(provider),
        onReconnect: () => codingAgentTileRecover(provider),
      })),
    },
    {
      id: "communication",
      title: t("Communication"),
      providers: [
        {
          id: "slack",
          name: "Slack",
          description: t("Share meeting outcomes with your team"),
          subtitle: slackStatus.workspaceName ?? undefined,
          logo: <IntegrationProviderLogo src="/slack-logo.png" alt="Slack" />,
          status: slackTileStatus(),
          onConnect: handleConnectSlack,
          onManage: () => setManageDialog("slack"),
        },
      ],
    },
    {
      id: "analytics",
      title: t("Analytics"),
      providers: [
        {
          id: "posthog",
          name: "PostHog",
          description: t("Dashboards, insights, and analytics for AI chat"),
          subtitle: posthogStatus.projectName ?? undefined,
          logo: (
            <IntegrationProviderLogo
              src="/posthog-logo-stacked.png"
              alt="PostHog"
            />
          ),
          status: posthogTileStatus(),
          onConnect: handleConnectPosthog,
          onManage: () => setManageDialog("posthog"),
        },
      ],
    },
    {
      id: "docs",
      title: t("Docs & Knowledge"),
      providers: [
        {
          id: "notion",
          name: "Notion",
          description: t("Let the AI read and update your Notion pages"),
          subtitle: notionStatus.workspaceName ?? undefined,
          logo: <IntegrationProviderLogo src="/notion-logo.png" alt="Notion" />,
          status: notionTileStatus(),
          onConnect: handleConnectNotion,
          onManage: () => setManageDialog("notion"),
        },
        {
          id: "granola",
          name: "Granola",
          description: t(
            "Import your Granola meeting notes into the company brain"
          ),
          subtitle: formatGranolaTileSubtitle(granolaStatusQuery.data),
          logo: (
            <IntegrationProviderLogo src="/granola-logo.png" alt="Granola" />
          ),
          status: granolaTileStatus(),
          onConnect: () => setGranolaDialogOpen(true),
          onManage: () => setGranolaDialogOpen(true),
        },
      ],
    },
  ];

  const renderManageDialog = () => {
    if (!manageDialog) return null;

    const feedback = dialogFeedback ? (
      <InlineNotice tone={dialogFeedback.tone}>
        {dialogFeedback.message}
      </InlineNotice>
    ) : null;

    const disconnectSection = (
      onDisconnect: () => void,
      isPending: boolean,
      disabled: boolean
    ) => (
      <div className="flex items-center justify-between gap-3 pt-2">
        <span className="text-xs font-medium text-muted-foreground">
          {t("Danger zone")}
        </span>
        <Button
          variant="destructive"
          size="sm"
          onClick={onDisconnect}
          disabled={disabled || isPending}
          className="shrink-0 border border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90"
        >
          {isPending ? t("Disconnecting…") : t("Disconnect")}
        </Button>
      </div>
    );

    switch (manageDialog) {
      case "google":
        return (
          <IntegrationManageDialog
            open
            feedback={feedback}
            onOpenChange={(open) => !open && setManageDialog(null)}
            title="Google Calendar"
            logo={
              <IntegrationProviderLogo
                src="/google-calendar-logo.png"
                alt="Google Calendar"
                className="mb-0 mt-0 h-8 w-8"
              />
            }
          >
            <div className="space-y-4">
              {googleStatus.email ? (
                <p className="text-xs text-muted-foreground">
                  {t("Connected as {email}", { email: googleStatus.email })}
                </p>
              ) : null}
              {disconnectSection(
                handleDisconnect,
                isDisconnectingGoogle,
                false
              )}
            </div>
          </IntegrationManageDialog>
        );

      case "outlook":
        return (
          <IntegrationManageDialog
            open
            feedback={feedback}
            onOpenChange={(open) => !open && setManageDialog(null)}
            title="Outlook Calendar"
            logo={
              <IntegrationProviderLogo
                src="/Microsoft_Outlook-Logo.wine-4240596842.png"
                alt="Outlook Calendar"
                className="mb-0 mt-0 h-8 w-8"
              />
            }
          >
            <div className="space-y-4">
              {outlookStatus.email ? (
                <p className="text-xs text-muted-foreground">
                  {t("Connected as {email}", { email: outlookStatus.email })}
                </p>
              ) : null}
              {disconnectSection(
                handleDisconnectOutlook,
                isDisconnectingOutlook,
                false
              )}
            </div>
          </IntegrationManageDialog>
        );

      case "vercel":
        return (
          <IntegrationManageDialog
            open
            feedback={feedback}
            onOpenChange={(open) => !open && setManageDialog(null)}
            title="Vercel"
            logo={
              <IntegrationProviderLogo
                src="/vercel-logo.svg"
                alt="Vercel"
                className="mb-0 mt-0 h-8 w-8"
              />
            }
          >
            <div className="space-y-4">
              {vercelStatus.accountEmail ? (
                <p className="text-xs text-muted-foreground">
                  {t("Connected as {email}", {
                    email: vercelStatus.accountEmail,
                  })}
                </p>
              ) : null}
              {vercelExpiresAgo ? (
                <Badge
                  variant="outline"
                  className={cn(
                    "text-micro",
                    vercelStatus.expiresAt &&
                      new Date(vercelStatus.expiresAt).getTime() <
                        Date.now() + 1000 * 60 * 60 * 24
                      ? "border-warning/40 text-warning"
                      : ""
                  )}
                >
                  {t("Expires {when}", { when: vercelExpiresAgo })}
                </Badge>
              ) : null}
              <IntegrationAccessControl
                integrationType="vercel"
                isConnected={vercelStatus.connected}
                canConfigure={canConfigureOrgIntegrations}
              />
              {disconnectSection(
                handleDisconnectVercel,
                disconnectVercel.isPending,
                !canConnectOrgIntegrations
              )}
            </div>
          </IntegrationManageDialog>
        );

      case "github":
        return (
          <IntegrationManageDialog
            open
            feedback={feedback}
            onOpenChange={(open) => !open && setManageDialog(null)}
            title="GitHub"
            logo={
              <IntegrationProviderLogo
                src="/github-invertocat-black.png"
                alt="GitHub"
                className="mb-0 mt-0 h-8 w-8"
              />
            }
          >
            <div className="space-y-4">
              {githubStatus.displayName ? (
                <p className="text-xs text-muted-foreground">
                  {t("Installed on {name}", { name: githubStatus.displayName })}
                </p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                {t(
                  "The AI assistant can read repositories, issues, pull requests, files, and Actions. Pull request writes stay with your coding agent."
                )}
              </p>
              {githubStatus.connected ? (
                <RepositoryDefaultsSettings
                  canConfigure={canConfigureOrgIntegrations}
                />
              ) : null}
              <IntegrationAccessControl
                integrationType="github"
                isConnected={githubStatus.connected}
                canConfigure={canConfigureOrgIntegrations}
              />
              {disconnectSection(
                handleDisconnectGithub,
                disconnectGithubMcp.isPending,
                !canConnectOrgIntegrations
              )}
            </div>
          </IntegrationManageDialog>
        );

      case "cursor":
      case "tembo":
      case "devin": {
        const agent = manageDialog;
        const agentLabel = codingAgentLabel(agent);
        const status = codingAgentStatuses[agent];
        const disconnect = disconnectCodingAgent[agent];
        return (
          <IntegrationManageDialog
            open
            feedback={feedback}
            onOpenChange={(open) => !open && setManageDialog(null)}
            title={agentLabel}
            logo={
              <IntegrationProviderLogo
                src={CODING_AGENT_SETUP[agent].logoSrc}
                alt={agentLabel}
                fill
                className="mb-0 mt-0 h-8 w-8"
              />
            }
          >
            <div className="space-y-4">
              {codingAgentSubtitle(status) ? (
                <p className="text-xs text-muted-foreground">
                  {codingAgentSubtitle(status)}
                </p>
              ) : null}
              {status.lastError ? (
                <InlineNotice tone="error">{status.lastError}</InlineNotice>
              ) : null}
              <p className="text-xs text-muted-foreground">
                {t("Usage is billed on your {provider} account.", {
                  provider: agentLabel,
                })}{" "}
                {CODING_AGENT_SETUP[agent].requirement}
              </p>
              {canConnectOrgIntegrations ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setManageDialog(null);
                    openCodingAgentDialog(agent, true);
                  }}
                >
                  {t("Replace key")}
                </Button>
              ) : null}
              <IntegrationAccessControl
                integrationType={agent}
                isConnected={status.connected}
                canConfigure={canConfigureOrgIntegrations}
              />
              {confirmingAgentDisconnect === manageDialog ? (
                <div className="space-y-3 rounded-lg border border-destructive/40 p-3">
                  <p className="text-pretty text-xs text-foreground">
                    {t(
                      "Disconnect {provider}? Implement can't launch {provider} runs until someone connects a key again. Runs in progress keep going.",
                      { provider: agentLabel }
                    )}
                  </p>
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmingAgentDisconnect(null)}
                      disabled={disconnect.isPending}
                    >
                      {t("Cancel")}
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => handleDisconnectCodingAgent(agent)}
                      disabled={disconnect.isPending}
                      className="border border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      {disconnect.isPending
                        ? t("Disconnecting…")
                        : t("Disconnect {provider}", { provider: agentLabel })}
                    </Button>
                  </div>
                </div>
              ) : (
                disconnectSection(
                  () => setConfirmingAgentDisconnect(agent),
                  disconnect.isPending,
                  !canConnectOrgIntegrations
                )
              )}
            </div>
          </IntegrationManageDialog>
        );
      }

      case "slack":
        return (
          <IntegrationManageDialog
            open
            feedback={feedback}
            onOpenChange={(open) => !open && setManageDialog(null)}
            title="Slack"
            logo={
              <IntegrationProviderLogo
                src="/slack-logo.png"
                alt="Slack"
                className="mb-0 mt-0 h-8 w-8"
              />
            }
          >
            <div className="space-y-4">
              {slackStatus.workspaceName ? (
                <p className="text-xs text-muted-foreground">
                  {t("Workspace: {name}", { name: slackStatus.workspaceName })}
                </p>
              ) : null}
              <IntegrationAccessControl
                integrationType="slack"
                isConnected={slackStatus.connected}
                canConfigure={canConfigureOrgIntegrations}
              />
              {disconnectSection(
                handleDisconnectSlack,
                disconnectSlack.isPending,
                !canConnectOrgIntegrations
              )}
            </div>
          </IntegrationManageDialog>
        );

      case "posthog":
        return (
          <IntegrationManageDialog
            open
            feedback={feedback}
            onOpenChange={(open) => !open && setManageDialog(null)}
            title="PostHog"
            logo={
              <IntegrationProviderLogo
                src="/posthog-logo-stacked.png"
                alt="PostHog"
                className="mb-0 mt-0 h-8 w-8"
              />
            }
          >
            <div className="space-y-4">
              {posthogStatus.lastValidationError ? (
                <p className="text-xs text-destructive">
                  {posthogStatus.lastValidationError}
                </p>
              ) : null}
              <div>
                <label className="mb-2 block text-xs font-medium text-muted-foreground">
                  {t("Default project")}
                </label>
                {!canConfigureOrgIntegrations ? (
                  <span className="text-xs text-muted-foreground">
                    {posthogStatus.projectName ??
                      t("Ask your admin to select a default project")}
                  </span>
                ) : posthogProjectsLoading ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <HugeiconsIcon icon={LinerIcon} className="animate-spin" />
                    {t("Loading projects…")}
                  </div>
                ) : posthogProjectsError ? (
                  <div className="flex items-center gap-2 text-xs text-destructive">
                    <HugeiconsIcon
                      icon={Cancel01Icon}
                      className="h-3.5 w-3.5"
                    />
                    <span>{t("Failed to load projects")}</span>
                    <button
                      type="button"
                      onClick={() => refetchPosthogProjects()}
                      className="underline hover:no-underline"
                    >
                      {t("Retry")}
                    </button>
                  </div>
                ) : posthogProjects && posthogProjects.length > 0 ? (
                  <Select
                    value={posthogStatus.projectId ?? undefined}
                    onValueChange={(projectId) => {
                      selectPosthogProject.mutate(projectId, {
                        onSuccess: () => {
                          setDialogFeedback({
                            tone: "success",
                            message: t("Default PostHog project updated"),
                          });
                          void invalidateIntegrationsStatus();
                        },
                        onError: (error) =>
                          setDialogFeedback({
                            tone: "error",
                            message:
                              error instanceof Error
                                ? error.message
                                : t(
                                    "Failed to update the default PostHog project"
                                  ),
                          }),
                      });
                    }}
                    disabled={selectPosthogProject.isPending}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder={t("Select a project…")} />
                    </SelectTrigger>
                    <SelectContent>
                      {posthogProjects.map((project) => (
                        <SelectItem key={project.id} value={project.id}>
                          {project.name}
                          {project.organizationName
                            ? ` (${project.organizationName})`
                            : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    {t("No projects found in the connected PostHog account")}
                  </span>
                )}
              </div>
              <IntegrationAccessControl
                integrationType="posthog"
                isConnected={posthogStatus.connected}
                canConfigure={canConfigureOrgIntegrations}
              />
              {disconnectSection(
                handleDisconnectPosthog,
                disconnectPosthogMcp.isPending,
                !canConnectOrgIntegrations
              )}
            </div>
          </IntegrationManageDialog>
        );

      case "notion":
        return (
          <IntegrationManageDialog
            open
            feedback={feedback}
            onOpenChange={(open) => !open && setManageDialog(null)}
            title="Notion"
            logo={
              <IntegrationProviderLogo
                src="/notion-logo.png"
                alt="Notion"
                className="mb-0 mt-0 h-8 w-8"
              />
            }
          >
            <div className="space-y-4">
              {notionStatus.workspaceName ? (
                <p className="text-xs text-muted-foreground">
                  {t("Workspace: {name}", { name: notionStatus.workspaceName })}
                </p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                {t(
                  "The AI assistant can search, read, and (with your confirmation) create or update pages the connected Notion account shared with Collabute. This connection is personal to you."
                )}
              </p>
              {disconnectSection(
                handleDisconnectNotion,
                disconnectNotion.isPending,
                false
              )}
            </div>
          </IntegrationManageDialog>
        );

      default:
        return null;
    }
  };

  if (integrationsLoading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-2 py-4 text-muted-foreground">
          <HugeiconsIcon icon={LinerIcon} className="animate-spin shrink-0" />
          <span className="text-sm">{t("Loading integration status…")}</span>
        </div>
      </div>
    );
  }

  return (
    <IntegrationsBentoView
      errorMessage={
        errorMessage ??
        mcpConnectorsLoadError ??
        (flowChromeConnection.error
          ? translateServerLabel(flowChromeConnection.error)
          : null)
      }
      categories={integrationCategories}
      manageDialog={renderManageDialog()}
      providerDialog={
        <>
          <CodingAgentConnectDialog
            open={providerDialog !== null}
            provider={providerDialog}
            hasAnyCodingAgent={CODING_AGENT_PROVIDERS.some(
              (provider) => codingAgentStatuses[provider].connected
            )}
            replacing={replacingCodingAgentKey}
            currentIsDefault={
              providerDialog
                ? codingAgentStatuses[providerDialog].isDefault
                : false
            }
            onOpenChange={(open) => {
              if (!open) setProviderDialog(null);
            }}
            onSubmit={(input) => {
              if (!providerDialog) return;
              return handleConnectCodingAgent(providerDialog, input);
            }}
            isPending={
              providerDialog
                ? connectCodingAgent[providerDialog].isPending
                : false
            }
          />
          <GranolaImportDialog
            open={granolaDialogOpen}
            onOpenChange={setGranolaDialogOpen}
          />
          {calendarProviderDialogs}
          {mcpConnectorDialog}
        </>
      }
    />
  );
}
