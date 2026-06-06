import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Cancel01Icon,
  CheckmarkSquare02Icon,
  LinerIcon,
} from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "../../lib/utils";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import {
  useConnectLinear,
  useDisconnectLinear,
  useLinearTeams,
  useSetLinearDefaultTeam,
  useSyncExternalTasks,
  useExternalTasksSyncStatus,
} from "../../hooks/use-external-task-queries";
import {
  useConnectJira,
  useDisconnectJira,
  useJiraProjects,
  useSetJiraDefaultProject,
} from "../../hooks/use-jira-queries";
import {
  useConnectVercel,
  useDisconnectVercel,
} from "../../hooks/use-vercel-queries";
import { formatLastSyncedLabel } from "../../lib/external-task-sync-utils";
import { toast } from "../../lib/toast";
import {
  useConnectSlack,
  useDisconnectSlack,
} from "../../hooks/use-slack-queries";
import {
  useConnectGithubMcp,
  useConnectPosthogMcp,
  useDisconnectGithubMcp,
  useDisconnectPosthogMcp,
} from "../../hooks/use-mcp-provider-queries";
import {
  useMyPermissions,
  useIntegrationSettings,
  useUpdateIntegrationSettings,
} from "../../hooks/use-org-settings";
import {
  useIntegrationsStatus,
  integrationsStatusKeys,
} from "../../hooks/use-integrations-status";
import { useBillingEntitlement } from "../../hooks/use-billing-queries";
import { Switch } from "../ui/switch";
import { SlackChannelPicker } from "../slack/slack-channel-picker";
import { trackEvent } from "../../lib/analytics/tracker";
import {
  INTEGRATION_EVENTS,
  LINEAR_EVENTS,
  JIRA_EVENTS,
  SLACK_EVENTS,
} from "../../lib/analytics/events";
import {
  getBillingTierLabel,
  getDefaultPaidTier,
} from "../../../shared/lib/billing";
import type { McpProviderConnectInput } from "../../../shared/types";

const ORG_ROLES = ["member", "pm", "admin", "owner"] as const;
const SHOW_GITHUB_INTEGRATION = false;

function formatRelativeTimestamp(timestamp: string | null): string | null {
  if (!timestamp) return null;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;

  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString();
}

function formatOutlookConnectionError(error?: string): string {
  if (error === "calendar_not_accessible") {
    return "This Microsoft account has no accessible Outlook calendar. Reconnect with the account that owns the calendar.";
  }

  return error ?? "Outlook connection failed";
}

/** Who can use this integration — shown only to admins when connected */
function IntegrationAccessControl({
  integrationType,
  isConnected,
  canConfigure,
}: {
  integrationType:
    | "linear"
    | "jira"
    | "slack"
    | "vercel"
    | "github"
    | "posthog";
  isConnected: boolean;
  canConfigure: boolean;
}) {
  const { data: settingsList } = useIntegrationSettings();
  const updateSettings = useUpdateIntegrationSettings();
  const settings = settingsList?.find(
    (s) => s.integrationType === integrationType
  );
  const allowedRoles = settings?.allowedRoles ?? ["member", "admin", "owner"];

  if (!isConnected || !canConfigure) return null;

  const handleToggle = (role: string, checked: boolean) => {
    const next = checked
      ? [...new Set([...allowedRoles, role])]
      : allowedRoles.filter((r) => r !== role);
    updateSettings.mutate(
      { integrationType, updates: { allowedRoles: next } },
      {
        onSuccess: () => toast.success("Access updated"),
        onError: (e) =>
          toast.error(e instanceof Error ? e.message : "Failed to update"),
      }
    );
  };

  return (
    <div className="border-t border-border px-4 py-3">
      <label className="text-xs font-medium text-muted-foreground mb-2 block">
        Who can use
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
            <span className="capitalize">{role}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

type IntegrationButtonProps = {
  isConnected: boolean;
  isLoading: boolean;
  isActionPending: boolean;
  pendingAction?: "connect" | "disconnect";
  onConnect: () => void;
  onDisconnect: () => void;
  /** When true, Connect is disabled and reason is shown (e.g. members for org integrations) */
  connectDisabled?: boolean;
  connectDisabledReason?: string;
  /** When true, Disconnect is hidden (e.g. members cannot disconnect org integrations) */
  disconnectDisabled?: boolean;
  /** Render a disabled connect button (instead of plain text) when connectDisabled is true */
  showDisabledConnectButton?: boolean;
  /** Optional badge label rendered next to disabled connect button */
  disabledBadgeLabel?: string;
  /** Tooltip/title shown for disabled connect affordance */
  disabledTooltip?: string;
  upgradeLabel?: string;
  onUpgrade?: () => void;
  connectLabel?: string;
};

/** Single button that shows Connect / Connected (green) / Disconnect? (red on hover) */
function IntegrationButton({
  isConnected,
  isLoading,
  isActionPending,
  pendingAction,
  onConnect,
  onDisconnect,
  connectDisabled,
  connectDisabledReason,
  disconnectDisabled,
  showDisabledConnectButton,
  disabledBadgeLabel,
  disabledTooltip,
  upgradeLabel,
  onUpgrade,
  connectLabel = "Connect",
}: IntegrationButtonProps) {
  const [isHovered, setIsHovered] = useState(false);
  const isDisconnecting = isActionPending && pendingAction === "disconnect";

  if (isLoading) {
    return (
      <HugeiconsIcon
        icon={LinerIcon}
        className="animate-spin text-muted-foreground"
      />
    );
  }

  if (!isConnected) {
    if (isDisconnecting) {
      return (
        <Button
          variant="outline"
          size="sm"
          disabled
          className="min-w-[120px] justify-center"
        >
          <HugeiconsIcon icon={LinerIcon} className="animate-spin mr-1.5" />
          Disconnecting
        </Button>
      );
    }

    if (connectDisabled && connectDisabledReason) {
      if (onUpgrade && upgradeLabel) {
        return (
          <div
            className="flex items-center gap-2"
            title={disabledTooltip ?? connectDisabledReason}
          >
            <Button
              variant="default"
              size="sm"
              disabled
              className="min-w-[120px]"
            >
              {connectLabel}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={onUpgrade}
              className="min-w-[96px] border-border/70 bg-background/50 hover:bg-accent"
            >
              {upgradeLabel}
            </Button>
          </div>
        );
      }

      if (showDisabledConnectButton) {
        return (
          <div
            className="flex items-center gap-2"
            title={disabledTooltip ?? connectDisabledReason}
          >
            <Button variant="default" size="sm" disabled>
              {connectLabel}
            </Button>
            {disabledBadgeLabel ? (
              <Badge variant="outline" className="text-[10px]">
                {disabledBadgeLabel}
              </Badge>
            ) : null}
          </div>
        );
      }
      return (
        <span className="text-xs text-muted-foreground">
          {connectDisabledReason}
        </span>
      );
    }
    return (
      <Button
        variant="default"
        size="sm"
        onClick={onConnect}
        disabled={isActionPending}
      >
        {isActionPending ? (
          <>
            <HugeiconsIcon icon={LinerIcon} className="animate-spin mr-1.5" />
            Connecting
          </>
        ) : (
          connectLabel
        )}
      </Button>
    );
  }

  if (disconnectDisabled) {
    return (
      <span className="flex items-center gap-1.5 text-xs text-success">
        <HugeiconsIcon icon={CheckmarkSquare02Icon} className="h-3.5 w-3.5" />
        Connected
      </span>
    );
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={onDisconnect}
      disabled={isActionPending}
      aria-label={isHovered ? "Disconnect integration" : "Connected"}
      className={cn(
        "min-w-[120px] justify-center transition-colors",
        isActionPending
          ? ""
          : isHovered
            ? "border-destructive/50 bg-destructive/10 text-destructive"
            : "border-success/30 bg-success/10 text-success"
      )}
    >
      {isActionPending ? (
        <>
          <HugeiconsIcon icon={LinerIcon} className="animate-spin mr-1.5" />
          Disconnecting
        </>
      ) : isHovered ? (
        <>
          <HugeiconsIcon icon={Cancel01Icon} />
          Disconnect?
        </>
      ) : (
        <>
          <HugeiconsIcon icon={CheckmarkSquare02Icon} className="h-4 w-4" />
          Connected
        </>
      )}
    </Button>
  );
}

function ProviderConnectDialog({
  open,
  onOpenChange,
  onSubmit,
  isPending,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: {
    accessToken: string;
    host?: string;
    allowedRepositories?: string[];
    allowedOwners?: string[];
  }) => void;
  isPending: boolean;
}) {
  const [accessToken, setAccessToken] = useState("");
  const [host, setHost] = useState("");
  const [allowedRepositories, setAllowedRepositories] = useState("");
  const [allowedOwners, setAllowedOwners] = useState("");

  const parseLines = (value: string) =>
    value
      .split(/[\n,]/)
      .map((entry) => entry.trim())
      .filter(Boolean);

  const handleSubmit = () => {
    onSubmit({
      accessToken,
      host: host.trim() || undefined,
      allowedRepositories: parseLines(allowedRepositories),
      allowedOwners: parseLines(allowedOwners),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Connect GitHub</DialogTitle>
          <DialogDescription>
            Connect this integration for your organization.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Access token
            </span>
            <Input
              type="password"
              value={accessToken}
              onChange={(event) => setAccessToken(event.target.value)}
              placeholder="github_pat_..."
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              API host
            </span>
            <Input
              value={host}
              onChange={(event) => setHost(event.target.value)}
              placeholder="https://api.github.com"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Allowed repositories
            </span>
            <Textarea
              value={allowedRepositories}
              onChange={(event) => setAllowedRepositories(event.target.value)}
              placeholder={"owner/repo\nowner/another-repo"}
              className="min-h-20 text-xs"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Allowed owners
            </span>
            <Input
              value={allowedOwners}
              onChange={(event) => setAllowedOwners(event.target.value)}
              placeholder="org-name, user-name"
            />
          </label>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={isPending || !accessToken.trim()}
          >
            {isPending ? "Connecting" : "Connect"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface IntegrationsSettingsProps {
  onOpenBilling?: () => void;
}

export function IntegrationsSettings({
  onOpenBilling,
}: IntegrationsSettingsProps) {
  type IntegrationType =
    | "google"
    | "outlook"
    | "linear"
    | "jira"
    | "vercel"
    | "slack"
    | "github"
    | "posthog";

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [providerDialog, setProviderDialog] = useState<"github" | null>(null);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [isDisconnectingGoogle, setIsDisconnectingGoogle] = useState(false);
  const [isConnectingOutlook, setIsConnectingOutlook] = useState(false);
  const [isDisconnectingOutlook, setIsDisconnectingOutlook] = useState(false);
  const [shouldLoadLinearTeams, setShouldLoadLinearTeams] = useState(false);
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

  /** Invalidate the snapshot cache — React Query refetchOnWindowFocus handles the rest */
  const invalidateIntegrationsStatus = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: integrationsStatusKeys.snapshot(),
    });
  }, [queryClient]);

  const googleStatusFromApi = integrationsStatus?.google ?? {
    connected: false,
  };
  const outlookStatusFromApi = integrationsStatus?.outlook ?? {
    connected: false,
  };
  const linearStatusFromApi = integrationsStatus?.linear ?? {
    connected: false,
    teamId: null,
    teamName: null,
    lastSyncedAt: null,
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
  const jiraStatusFromApi = integrationsStatus?.jira ?? {
    connected: false,
    cloudId: null,
    siteUrl: null,
    siteName: null,
    projectId: null,
    projectName: null,
    lastSyncedAt: null,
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
  const linearStatus = optimisticallyDisconnected.linear
    ? { ...linearStatusFromApi, connected: false, teamId: null, teamName: null }
    : linearStatusFromApi;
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
  const githubStatus = optimisticallyDisconnected.github
    ? { ...githubStatusFromApi, connected: false }
    : githubStatusFromApi;
  const posthogStatus = optimisticallyDisconnected.posthog
    ? {
        ...posthogStatusFromApi,
        connected: false,
        status: "disconnected" as const,
        projectId: null,
        projectName: null,
      }
    : posthogStatusFromApi;
  const jiraStatus = optimisticallyDisconnected.jira
    ? {
        ...jiraStatusFromApi,
        connected: false,
        projectId: null,
        projectName: null,
        siteName: null,
      }
    : jiraStatusFromApi;
  const linearConnected = linearStatus.connected;
  const jiraConnected = jiraStatus.connected;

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

  // Linear integration
  const connectLinear = useConnectLinear();
  const disconnectLinear = useDisconnectLinear();
  const syncLinearTasks = useSyncExternalTasks("LINEAR");
  const syncJiraTasks = useSyncExternalTasks("JIRA");
  const { data: linearSyncStatus } = useExternalTasksSyncStatus(
    linearConnected,
    "LINEAR"
  );
  const { data: jiraSyncStatus } = useExternalTasksSyncStatus(
    jiraConnected,
    "JIRA"
  );
  const [isConnectingLinear, setIsConnectingLinear] = useState(false);
  const {
    data: linearTeams,
    isLoading: teamsLoading,
    isError: teamsError,
    error: teamsQueryError,
    refetch: refetchTeams,
  } = useLinearTeams(linearConnected && shouldLoadLinearTeams);
  const setDefaultTeam = useSetLinearDefaultTeam();

  // Jira integration
  const connectJira = useConnectJira();
  const disconnectJira = useDisconnectJira();
  const [isConnectingJira, setIsConnectingJira] = useState(false);
  const [shouldLoadJiraProjects, setShouldLoadJiraProjects] = useState(false);
  const {
    data: jiraProjects,
    isLoading: jiraProjectsLoading,
    isError: jiraProjectsError,
    refetch: refetchJiraProjects,
  } = useJiraProjects(jiraConnected && shouldLoadJiraProjects);
  const setDefaultJiraProject = useSetJiraDefaultProject();
  const needsJiraProjectSelection = jiraConnected && !jiraStatus.projectId;

  const connectVercel = useConnectVercel();
  const disconnectVercel = useDisconnectVercel();
  const [isConnectingVercel, setIsConnectingVercel] = useState(false);

  // Slack integration
  const connectSlack = useConnectSlack();
  const disconnectSlack = useDisconnectSlack();
  const [isConnectingSlack, setIsConnectingSlack] = useState(false);

  const connectGithubMcp = useConnectGithubMcp();
  const disconnectGithubMcp = useDisconnectGithubMcp();
  const connectPosthogMcp = useConnectPosthogMcp();
  const disconnectPosthogMcp = useDisconnectPosthogMcp();

  // Org integrations (Slack, Linear) — only admins/owners can connect/configure
  const { data: permissions } = useMyPermissions();
  const canConnectOrgIntegrations =
    permissions?.role === "admin" || permissions?.role === "owner";
  const canConfigureOrgIntegrations =
    permissions?.permissions?.includes("integration:configure") ??
    canConnectOrgIntegrations;
  const posthogConnectDisabledReason = "Ask your admin to connect";
  const { data: entitlement } = useBillingEntitlement();
  const canUsePremiumIntegrations =
    entitlement?.gates.canUsePremiumIntegrations !== false;
  const requiredIntegrationTier = entitlement
    ? entitlement.currentTier === "starter"
      ? getDefaultPaidTier(entitlement.requiredTier)
      : entitlement.requiredTier
    : "teams";
  const requiredIntegrationTierLabel = getBillingTierLabel(
    requiredIntegrationTier
  );
  const premiumDisabledReason = `Upgrade to ${requiredIntegrationTierLabel} to unlock Linear, Slack, and Vercel`;
  const needsLinearTeamSelection = linearConnected && !linearStatus.teamId;
  const teamsErrorMessage =
    teamsQueryError instanceof Error ? teamsQueryError.message : null;
  const linearTeamsErrorText =
    teamsErrorMessage?.replace(/^\[LINEAR_TEAMS_\d+\]\s*/, "") ??
    "Failed to load teams";
  const vercelExpiresAgo = formatRelativeTimestamp(vercelStatus.expiresAt);

  useEffect(() => {
    if (linearConnected && !linearStatus.teamId) {
      setShouldLoadLinearTeams(true);
    }
    if (!linearConnected) {
      setShouldLoadLinearTeams(false);
    }
  }, [linearConnected, linearStatus.teamId]);

  useEffect(() => {
    if (jiraConnected && !jiraStatus.projectId) {
      setShouldLoadJiraProjects(true);
    }
    if (!jiraConnected) {
      setShouldLoadJiraProjects(false);
    }
  }, [jiraConnected, jiraStatus.projectId]);

  useEffect(() => {
    if (!googleStatusFromApi.connected) clearOptimisticDisconnect("google");
    if (!outlookStatusFromApi.connected) clearOptimisticDisconnect("outlook");
    if (!linearStatusFromApi.connected) clearOptimisticDisconnect("linear");
    if (!jiraStatusFromApi.connected) clearOptimisticDisconnect("jira");
    if (!vercelStatusFromApi.connected) clearOptimisticDisconnect("vercel");
    if (!slackStatusFromApi.connected) clearOptimisticDisconnect("slack");
    if (!githubStatusFromApi.connected) clearOptimisticDisconnect("github");
    if (!posthogStatusFromApi.connected) clearOptimisticDisconnect("posthog");
  }, [
    clearOptimisticDisconnect,
    googleStatusFromApi.connected,
    outlookStatusFromApi.connected,
    githubStatusFromApi.connected,
    jiraStatusFromApi.connected,
    linearStatusFromApi.connected,
    posthogStatusFromApi.connected,
    slackStatusFromApi.connected,
    vercelStatusFromApi.connected,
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
        setErrorMessage(result.error ?? "Connection failed");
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
    const unsubscribe = window.collabute.outlookCalendar.onCallback((result) => {
      if (!result.success) {
        setOptimisticallyConnectedOutlook(null);
        setErrorMessage(formatOutlookConnectionError(result.error));
      } else {
        setOptimisticallyConnectedOutlook({ email: result.email });
        setErrorMessage(null);
      }
      setIsConnectingOutlook(false);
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
        setErrorMessage(result.error ?? "Vercel linking failed");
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
        setErrorMessage(result.error ?? "Failed to connect");
        trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
          integrationType: "google_calendar",
          errorMessage: result.error,
        });
      }
    } catch (error) {
      setOptimisticallyConnectedGoogle(null);
      console.error("[Integrations] Error connecting:", error);
      setErrorMessage("Failed to connect to Google");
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
        setErrorMessage("Failed to disconnect");
      }
    } catch (error) {
      clearOptimisticDisconnect("google");
      console.error("[Integrations] Error disconnecting:", error);
      setErrorMessage("Failed to disconnect");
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
        setErrorMessage(result.error ?? "Failed to connect Outlook");
        trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
          integrationType: "outlook_calendar",
          errorMessage: result.error,
        });
      }
    } catch (error) {
      setOptimisticallyConnectedOutlook(null);
      console.error("[Integrations] Error connecting Outlook:", error);
      setErrorMessage("Failed to connect Outlook");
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
        setErrorMessage("Failed to disconnect Outlook");
      }
    } catch (error) {
      clearOptimisticDisconnect("outlook");
      console.error("[Integrations] Error disconnecting Outlook:", error);
      setErrorMessage("Failed to disconnect Outlook");
    } finally {
      setIsDisconnectingOutlook(false);
    }
  };

  const handleConnectMcpProvider = (
    provider: "github",
    input: McpProviderConnectInput
  ) => {
    clearOptimisticDisconnect(provider);
    setErrorMessage(null);
    connectGithubMcp.mutate(input, {
      onSuccess: () => {
        toast.success("GitHub connected");
        setProviderDialog(null);
        void invalidateIntegrationsStatus();
      },
      onError: (error) => {
        toast.error(
          error instanceof Error
            ? error.message
            : `Failed to connect ${provider}`
        );
      },
    });
  };

  if (integrationsLoading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-2 py-4 text-muted-foreground">
          <HugeiconsIcon icon={LinerIcon} className="animate-spin shrink-0" />
          <span className="text-sm">Loading integration status...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Section Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-label">Integrations</h3>
      </div>

      {/* Error Message */}
      {errorMessage && (
        <div className="flex items-center gap-2 px-3 py-2 text-sm text-destructive bg-destructive/10 rounded-lg border border-destructive/20">
          <HugeiconsIcon
            icon={Cancel01Icon}
            weight="regular"
            className="h-4 w-4 shrink-0"
          />
          {errorMessage}
        </div>
      )}

      {SHOW_GITHUB_INTEGRATION ? (
        <ProviderConnectDialog
          open={providerDialog === "github"}
          onOpenChange={(open) => setProviderDialog(open ? "github" : null)}
          onSubmit={(input) => handleConnectMcpProvider("github", input)}
          isPending={connectGithubMcp.isPending}
        />
      ) : null}
      {/* Google Integration Card */}
      <div>
        <Card className="border-border py-0">
          <CardContent className="p-0">
            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-4">
                {/* Logo - white bg in dark mode, dark bg in light mode for contrast */}
                <div className="h-10 w-10 rounded-full bg-neutral-800 dark:bg-white flex items-center justify-center shadow-sm border border-border">
                  <img
                    src="/google-calendar-logo.png"
                    alt="Google Calendar"
                    className="h-6 w-6 object-contain"
                  />
                </div>

                {/* Info */}
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground">
                    Google Calendar
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {googleStatus.connected
                      ? googleStatus.needsReauth
                        ? "Reconnect to restore contact avatars and calendar access"
                        : (googleStatus.email ?? "")
                      : "Read upcoming calendar events for reminders"}
                  </span>
                </div>
              </div>

              <IntegrationButton
                isConnected={googleStatus.connected && !googleStatus.needsReauth}
                isLoading={false}
                isActionPending={isConnectingGoogle || isDisconnectingGoogle}
                pendingAction={
                  isDisconnectingGoogle
                    ? "disconnect"
                    : isConnectingGoogle
                      ? "connect"
                      : undefined
                }
                onConnect={handleConnect}
                onDisconnect={handleDisconnect}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Outlook Integration Card */}
      <div>
        <Card className="border-border py-0">
          <CardContent className="p-0">
            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-4">
                <div className="h-10 w-10 rounded-full bg-neutral-800 dark:bg-white flex items-center justify-center shadow-sm border border-border">
                  <img
                    src="/Microsoft_Outlook-Logo.wine-4240596842.png"
                    alt="Outlook Calendar"
                    className="h-6 w-6 object-contain"
                  />
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground">
                    Outlook Calendar
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {outlookStatus.connected
                      ? outlookStatus.needsReauth
                        ? "Reconnect to restore Outlook calendar access"
                        : (outlookStatus.email ?? "")
                      : "Read and write Outlook calendar events"}
                  </span>
                </div>
              </div>

              <IntegrationButton
                isConnected={
                  outlookStatus.connected && !outlookStatus.needsReauth
                }
                isLoading={false}
                isActionPending={isConnectingOutlook || isDisconnectingOutlook}
                pendingAction={
                  isDisconnectingOutlook
                    ? "disconnect"
                    : isConnectingOutlook
                      ? "connect"
                      : undefined
                }
                onConnect={handleConnectOutlook}
                onDisconnect={handleDisconnectOutlook}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Linear Integration Card */}
      <Card
        className="relative z-10 overflow-visible border-border py-0"
        data-tour="connect-first-integration"
      >
        <CardContent className="overflow-visible p-0">
          <div className="flex items-center justify-between p-4">
            <div className="flex items-center gap-4">
              {/* Linear Logo */}
              <div className="h-10 w-10 rounded-full bg-neutral-800 dark:bg-white flex items-center justify-center shadow-sm border border-border">
                <img
                  src="/linear-dark.webp"
                  alt="Linear"
                  className="h-6 w-6 object-contain block dark:hidden"
                />
                <img
                  src="/linear-icon.png"
                  alt="Linear"
                  className="h-6 w-6 object-contain hidden dark:block"
                />
              </div>

              {/* Info */}
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">
                  Linear
                </span>
                <span className="text-xs text-muted-foreground">
                  {linearStatus?.connected && linearStatus.teamName
                    ? `Team: ${linearStatus.teamName}`
                    : linearStatus?.connected
                      ? "Select a team to sync tasks"
                      : "Sync tasks and create issues from meetings"}
                </span>
              </div>
            </div>

            {needsLinearTeamSelection ? (
              <span className="text-xs font-medium text-warning bg-warning/10 border border-warning/30 px-3 py-1.5 rounded-md">
                Select team below
              </span>
            ) : (
              <IntegrationButton
                isConnected={linearConnected}
                isLoading={false}
                isActionPending={
                  isConnectingLinear || disconnectLinear.isPending
                }
                pendingAction={
                  disconnectLinear.isPending &&
                  optimisticallyDisconnected.linear
                    ? "disconnect"
                    : isConnectingLinear
                      ? "connect"
                      : undefined
                }
                onConnect={() => {
                  clearOptimisticDisconnect("linear");
                  trackEvent(INTEGRATION_EVENTS.CLICKED_CONNECT, {
                    integrationType: "linear",
                  });
                  trackEvent(INTEGRATION_EVENTS.STARTED_AUTH, {
                    integrationType: "linear",
                  });
                  setIsConnectingLinear(true);
                  connectLinear.mutate(undefined, {
                    onSuccess: () => {
                      toast.success("Linear connected — syncing your tasks...");
                      void invalidateIntegrationsStatus();
                    },
                    onError: (err) =>
                      toast.error(
                        err instanceof Error
                          ? err.message
                          : "Failed to connect Linear"
                      ),
                  });
                  setTimeout(() => setIsConnectingLinear(false), 2500);
                }}
                onDisconnect={() => {
                  startOptimisticDisconnect("linear");
                  disconnectLinear.mutate(undefined, {
                    onSuccess: () => {
                      void invalidateIntegrationsStatus();
                    },
                    onError: () => {
                      clearOptimisticDisconnect("linear");
                    },
                  });
                }}
                connectDisabledReason={
                  jiraConnected
                    ? "Disconnect Jira first to use Linear"
                    : "Ask your admin to connect"
                }
                disconnectDisabled={!canConnectOrgIntegrations}
                connectDisabled={!canConnectOrgIntegrations || jiraConnected}
              />
            )}
          </div>

          {linearConnected && (
            <div className="border-t border-border px-4 py-3 space-y-2">
              <p className="text-xs text-muted-foreground">
                {linearSyncStatus?.lastSyncError ??
                  formatLastSyncedLabel(linearSyncStatus?.lastSyncedAt ?? null) ??
                  "Not synced yet"}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="xs"
                  type="button"
                  onClick={() =>
                    syncLinearTasks.mutate({
                      providerType: "LINEAR",
                      fullSync: false,
                    })
                  }
                >
                  Sync now
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  type="button"
                  onClick={() =>
                    syncLinearTasks.mutate({
                      providerType: "LINEAR",
                      fullSync: true,
                    })
                  }
                >
                  Full resync
                </Button>
              </div>
            </div>
          )}

          {/* Team selector - visible when connected; editable only for admins */}
          {linearConnected && (
            <div className="border-t border-border px-4 py-3">
              <label className="text-xs font-medium text-muted-foreground mb-2 block">
                Default team
              </label>
              {!canConfigureOrgIntegrations && linearStatus.teamId ? (
                <span className="text-xs text-muted-foreground">
                  {linearStatus.teamName ?? "Selected team"}
                </span>
              ) : !shouldLoadLinearTeams && linearStatus.teamId ? (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-muted-foreground">
                    Current: {linearStatus.teamName ?? "Selected team"}
                  </span>
                  <Button
                    variant="ghost"
                    size="xs"
                    type="button"
                    onClick={() => setShouldLoadLinearTeams(true)}
                    className="h-6 px-2"
                  >
                    Change
                  </Button>
                </div>
              ) : teamsLoading ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <HugeiconsIcon icon={LinerIcon} className="animate-spin" />
                  Loading teams...
                </div>
              ) : teamsError ? (
                <div className="flex items-center gap-2 text-xs text-destructive">
                  <HugeiconsIcon icon={Cancel01Icon} className="h-3.5 w-3.5" />
                  <span>{linearTeamsErrorText}</span>
                  <button
                    type="button"
                    onClick={() => refetchTeams()}
                    className="underline hover:no-underline"
                  >
                    Retry
                  </button>
                </div>
              ) : canConfigureOrgIntegrations &&
                linearTeams &&
                linearTeams.length > 0 ? (
                <Select
                  value={linearStatus?.teamId ?? undefined}
                  onOpenChange={(open) => {
                    if (open) {
                      setShouldLoadLinearTeams(true);
                    }
                  }}
                  onValueChange={(teamId) => {
                    const team = linearTeams.find((t) => t.id === teamId);
                    trackEvent(LINEAR_EVENTS.TEAM_SELECTED, {
                      teamId,
                      teamName: team?.name,
                    });
                    setDefaultTeam.mutate(teamId, {
                      onSuccess: () => {
                        void invalidateIntegrationsStatus();
                      },
                    });
                  }}
                  disabled={setDefaultTeam.isPending}
                >
                  <SelectTrigger className="w-full max-w-xs">
                    <SelectValue placeholder="Select a team..." />
                  </SelectTrigger>
                  <SelectContent>
                    {linearTeams.map((team) => (
                      <SelectItem key={team.id} value={team.id}>
                        {team.name} ({team.key})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : !canConfigureOrgIntegrations && !linearStatus.teamId ? (
                <span className="text-xs text-muted-foreground">
                  Ask your admin to select a default team
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">
                  No teams found in your Linear workspace
                </span>
              )}
            </div>
          )}
          <IntegrationAccessControl
            integrationType="linear"
            isConnected={linearConnected}
            canConfigure={canConfigureOrgIntegrations}
          />
        </CardContent>
      </Card>

      {/* Jira Integration Card */}
      <Card className="relative z-10 overflow-visible border-border py-0">
        <CardContent className="overflow-visible p-0">
          <div className="flex items-center justify-between p-4">
            <div className="flex items-center gap-4">
              {/* Jira Logo */}
              <div className="h-10 w-10 rounded-full bg-white flex items-center justify-center shadow-sm border border-border">
                <img
                  src="/jira-logo.png"
                  alt="Jira"
                  className="h-6 w-6 object-contain"
                />
              </div>

              {/* Info */}
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">
                  Jira
                </span>
                <span className="text-xs text-muted-foreground">
                  {jiraStatus?.connected && jiraStatus.projectName
                    ? `Project: ${jiraStatus.projectName}`
                    : jiraStatus?.connected && jiraStatus.siteName
                      ? `Site: ${jiraStatus.siteName} — select a project`
                      : "Sync Jira issues and track tasks from meetings"}
                </span>
              </div>
            </div>

            {needsJiraProjectSelection ? (
              <span className="text-xs font-medium text-warning bg-warning/10 border border-warning/30 px-3 py-1.5 rounded-md">
                Select project below
              </span>
            ) : (
              <IntegrationButton
                isConnected={jiraConnected}
                isLoading={false}
                isActionPending={isConnectingJira || disconnectJira.isPending}
                pendingAction={
                  disconnectJira.isPending && optimisticallyDisconnected.jira
                    ? "disconnect"
                    : isConnectingJira
                      ? "connect"
                      : undefined
                }
                onConnect={() => {
                  clearOptimisticDisconnect("jira");
                  trackEvent(INTEGRATION_EVENTS.CLICKED_CONNECT, {
                    integrationType: "jira",
                  });
                  trackEvent(INTEGRATION_EVENTS.STARTED_AUTH, {
                    integrationType: "jira",
                  });
                  setIsConnectingJira(true);
                  connectJira.mutate(undefined, {
                    onSuccess: () => {
                      toast.success("Jira connected — syncing your issues...");
                      void invalidateIntegrationsStatus();
                    },
                    onError: (err) =>
                      toast.error(
                        err instanceof Error
                          ? err.message
                          : "Failed to connect Jira"
                      ),
                  });
                  setTimeout(() => setIsConnectingJira(false), 2500);
                }}
                onDisconnect={() => {
                  startOptimisticDisconnect("jira");
                  disconnectJira.mutate(undefined, {
                    onSuccess: () => {
                      void invalidateIntegrationsStatus();
                    },
                    onError: () => {
                      clearOptimisticDisconnect("jira");
                    },
                  });
                }}
                connectDisabledReason={
                  linearConnected
                    ? "Disconnect Linear first to use Jira"
                    : !canUsePremiumIntegrations
                      ? premiumDisabledReason
                      : "Ask your admin to connect"
                }
                showDisabledConnectButton={!canUsePremiumIntegrations}
                disabledBadgeLabel={
                  !canUsePremiumIntegrations
                    ? requiredIntegrationTierLabel
                    : undefined
                }
                disabledTooltip={
                  !canUsePremiumIntegrations
                    ? `Upgrade to ${requiredIntegrationTierLabel}`
                    : undefined
                }
                upgradeLabel={
                  !canUsePremiumIntegrations ? "Upgrade" : undefined
                }
                onUpgrade={
                  !canUsePremiumIntegrations ? onOpenBilling : undefined
                }
                disconnectDisabled={!canConnectOrgIntegrations}
                connectDisabled={
                  !canUsePremiumIntegrations ||
                  !canConnectOrgIntegrations ||
                  linearConnected
                }
              />
            )}
          </div>

          {jiraConnected && (
            <div className="border-t border-border px-4 py-3 space-y-2">
              <p className="text-xs text-muted-foreground">
                {jiraSyncStatus?.lastSyncError ??
                  formatLastSyncedLabel(jiraSyncStatus?.lastSyncedAt ?? null) ??
                  "Not synced yet"}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="xs"
                  type="button"
                  onClick={() =>
                    syncJiraTasks.mutate({
                      providerType: "JIRA",
                      fullSync: false,
                    })
                  }
                >
                  Sync now
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  type="button"
                  onClick={() =>
                    syncJiraTasks.mutate({
                      providerType: "JIRA",
                      fullSync: true,
                    })
                  }
                >
                  Full resync
                </Button>
              </div>
            </div>
          )}

          {/* Project selector - visible when connected; editable only for admins */}
          {jiraConnected && (
            <div className="border-t border-border px-4 py-3">
              <label className="text-xs font-medium text-muted-foreground mb-2 block">
                Default project
              </label>
              {!canConfigureOrgIntegrations && jiraStatus.projectId ? (
                <span className="text-xs text-muted-foreground">
                  {jiraStatus.projectName ?? "Selected project"}
                </span>
              ) : !shouldLoadJiraProjects && jiraStatus.projectId ? (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-muted-foreground">
                    Current: {jiraStatus.projectName ?? "Selected project"}
                  </span>
                  <Button
                    variant="ghost"
                    size="xs"
                    type="button"
                    onClick={() => setShouldLoadJiraProjects(true)}
                    className="h-6 px-2"
                  >
                    Change
                  </Button>
                </div>
              ) : jiraProjectsLoading ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <HugeiconsIcon icon={LinerIcon} className="animate-spin" />
                  Loading projects...
                </div>
              ) : jiraProjectsError ? (
                <div className="flex items-center gap-2 text-xs text-destructive">
                  <HugeiconsIcon icon={Cancel01Icon} className="h-3.5 w-3.5" />
                  <span>Failed to load projects</span>
                  <button
                    type="button"
                    onClick={() => refetchJiraProjects()}
                    className="underline hover:no-underline"
                  >
                    Retry
                  </button>
                </div>
              ) : canConfigureOrgIntegrations &&
                jiraProjects &&
                jiraProjects.length > 0 ? (
                <Select
                  value={jiraStatus?.projectId ?? undefined}
                  onOpenChange={(open) => {
                    if (open) {
                      setShouldLoadJiraProjects(true);
                    }
                  }}
                  onValueChange={(projectId) => {
                    const project = jiraProjects.find(
                      (p) => p.id === projectId
                    );
                    trackEvent(JIRA_EVENTS.PROJECT_SELECTED, {
                      projectId,
                      projectName: project?.name,
                    });
                    setDefaultJiraProject.mutate(projectId, {
                      onSuccess: () => {
                        void invalidateIntegrationsStatus();
                      },
                    });
                  }}
                  disabled={setDefaultJiraProject.isPending}
                >
                  <SelectTrigger className="w-full max-w-xs">
                    <SelectValue placeholder="Select a project..." />
                  </SelectTrigger>
                  <SelectContent>
                    {jiraProjects.map((project) => (
                      <SelectItem key={project.id} value={project.id}>
                        {project.name} ({project.key})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : !canConfigureOrgIntegrations && !jiraStatus.projectId ? (
                <span className="text-xs text-muted-foreground">
                  Ask your admin to select a default project
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">
                  No projects found in your Jira site
                </span>
              )}
            </div>
          )}
          <IntegrationAccessControl
            integrationType="jira"
            isConnected={jiraConnected}
            canConfigure={canConfigureOrgIntegrations}
          />
        </CardContent>
      </Card>

      {/* Vercel Integration Card */}
      <Card className="border-border py-0">
        <CardContent className="p-0">
          <div className="flex items-center justify-between p-4">
            <div className="flex items-center gap-4">
              <div className="h-10 w-10 rounded-full bg-white flex items-center justify-center shadow-sm border border-border">
                <img
                  src="/vercel-logo.svg"
                  alt="Vercel"
                  className="h-7 w-7 object-contain"
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium text-foreground">
                  Vercel
                </span>
                <span className="text-xs text-muted-foreground">
                  {vercelStatus.connected
                    ? `Connected${vercelStatus.accountEmail ? ` (${vercelStatus.accountEmail})` : ""}`
                    : "Deployments, build logs, and runtime incidents"}
                </span>
                {vercelStatus.connected ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {vercelExpiresAgo ? (
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px]",
                          vercelStatus.expiresAt &&
                            new Date(vercelStatus.expiresAt).getTime() <
                              Date.now() + 1000 * 60 * 60 * 24
                            ? "border-warning/40 text-warning"
                            : ""
                        )}
                      >
                        Expires {vercelExpiresAgo}
                      </Badge>
                    ) : null}
                    {Array.isArray(vercelStatus.scope) &&
                    vercelStatus.scope.length > 0 ? (
                      <Badge variant="outline" className="text-[10px]">
                        {vercelStatus.scope.length} scope
                        {vercelStatus.scope.length === 1 ? "" : "s"}
                      </Badge>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>

            <IntegrationButton
              isConnected={vercelStatus.connected}
              isLoading={false}
              isActionPending={isConnectingVercel || disconnectVercel.isPending}
              pendingAction={
                disconnectVercel.isPending && optimisticallyDisconnected.vercel
                  ? "disconnect"
                  : isConnectingVercel
                    ? "connect"
                    : undefined
              }
              onConnect={() => {
                clearOptimisticDisconnect("vercel");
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
                      toast.success("Vercel connected");
                      void invalidateIntegrationsStatus();
                    } else {
                      toast.error(result.error ?? "Failed to connect Vercel");
                    }
                  },
                  onError: (err) =>
                    toast.error(
                      err instanceof Error
                        ? err.message
                        : "Failed to connect Vercel"
                    ),
                  onSettled: () => setIsConnectingVercel(false),
                });
              }}
              onDisconnect={() => {
                startOptimisticDisconnect("vercel");
                disconnectVercel.mutate(undefined, {
                  onSuccess: () => {
                    void invalidateIntegrationsStatus();
                  },
                  onError: () => {
                    clearOptimisticDisconnect("vercel");
                  },
                });
              }}
              connectDisabledReason={
                !canUsePremiumIntegrations
                  ? premiumDisabledReason
                  : "Ask your admin to connect"
              }
              upgradeLabel={!canUsePremiumIntegrations ? "Upgrade" : undefined}
              onUpgrade={!canUsePremiumIntegrations ? onOpenBilling : undefined}
              disconnectDisabled={!canConnectOrgIntegrations}
              connectDisabled={
                !canUsePremiumIntegrations || !canConnectOrgIntegrations
              }
            />
          </div>

          <IntegrationAccessControl
            integrationType="vercel"
            isConnected={vercelStatus.connected}
            canConfigure={canConfigureOrgIntegrations}
          />
        </CardContent>
      </Card>

      {SHOW_GITHUB_INTEGRATION ? (
        <>
          {/* GitHub MCP Integration Card */}
          <Card className="border-border py-0">
            <CardContent className="p-0">
              <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-4">
                  <div className="h-10 w-10 rounded-full bg-white flex items-center justify-center shadow-sm border border-border">
                    <img
                      src="/github-invertocat-black.png"
                      alt="GitHub"
                      className="h-7 w-7 object-contain"
                    />
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium text-foreground">
                      GitHub
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {githubStatus.connected
                        ? githubStatus.displayName
                          ? `Connected: ${githubStatus.displayName}`
                          : "Connected for repository MCP tools"
                        : "Issues, pull requests, files, and Actions for AI chat"}
                    </span>
                    {githubStatus.lastValidationError ? (
                      <span className="text-[11px] text-destructive">
                        {githubStatus.lastValidationError}
                      </span>
                    ) : null}
                  </div>
                </div>
                <IntegrationButton
                  isConnected={githubStatus.connected}
                  isLoading={false}
                  isActionPending={
                    connectGithubMcp.isPending || disconnectGithubMcp.isPending
                  }
                  pendingAction={
                    disconnectGithubMcp.isPending &&
                    optimisticallyDisconnected.github
                      ? "disconnect"
                      : connectGithubMcp.isPending
                        ? "connect"
                        : undefined
                  }
                  onConnect={() => setProviderDialog("github")}
                  onDisconnect={() => {
                    startOptimisticDisconnect("github");
                    disconnectGithubMcp.mutate(undefined, {
                      onSuccess: () => void invalidateIntegrationsStatus(),
                      onError: () => clearOptimisticDisconnect("github"),
                    });
                  }}
                  connectDisabledReason="Ask your admin to connect"
                  disconnectDisabled={!canConnectOrgIntegrations}
                  connectDisabled={!canConnectOrgIntegrations}
                />
              </div>
              {githubStatus.connected ? (
                <div className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
                  {[
                    ...(githubStatus.allowedResources.repositories ?? []),
                    ...(githubStatus.allowedResources.owners ?? []).map(
                      (owner) => `${owner}/*`
                    ),
                  ].length > 0
                    ? `Allowed: ${[
                        ...(githubStatus.allowedResources.repositories ?? []),
                        ...(githubStatus.allowedResources.owners ?? []).map(
                          (owner) => `${owner}/*`
                        ),
                      ].join(", ")}`
                    : "Allowed repositories are unrestricted for this token."}
                </div>
              ) : null}
              <IntegrationAccessControl
                integrationType="github"
                isConnected={githubStatus.connected}
                canConfigure={canConfigureOrgIntegrations}
              />
            </CardContent>
          </Card>
        </>
      ) : null}

      {/* PostHog MCP Integration Card */}
      <Card className="relative z-10 overflow-visible border-border py-0">
        <CardContent className="overflow-visible p-0">
          <div className="flex items-center justify-between p-4">
            <div className="flex items-center gap-4">
              <div className="h-10 w-10 rounded-full bg-white flex items-center justify-center shadow-sm border border-border">
                <img
                  src="/posthog-logo-stacked.png"
                  alt="PostHog"
                  className="h-[22px] w-[22px] object-contain"
                />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">
                  PostHog
                </span>
                <span className="text-xs text-muted-foreground">
                  {posthogStatus.connected
                    ? "Connected for AI chat analytics"
                    : "Dashboards, insights, errors, and analytics for AI chat"}
                </span>
                {posthogStatus.lastValidationError ? (
                  <span className="text-[11px] text-destructive">
                    {posthogStatus.lastValidationError}
                  </span>
                ) : null}
              </div>
            </div>
            <IntegrationButton
              isConnected={posthogStatus.connected}
              isLoading={false}
              isActionPending={
                connectPosthogMcp.isPending || disconnectPosthogMcp.isPending
              }
              pendingAction={
                disconnectPosthogMcp.isPending &&
                optimisticallyDisconnected.posthog
                  ? "disconnect"
                  : connectPosthogMcp.isPending
                    ? "connect"
                    : undefined
              }
              onConnect={() => {
                clearOptimisticDisconnect("posthog");
                connectPosthogMcp.mutate(undefined, {
                  onSuccess: (result) => {
                    if (result.success) {
                      toast.success("PostHog connected");
                      void invalidateIntegrationsStatus();
                    } else {
                      toast.error(result.error ?? "Failed to connect PostHog");
                    }
                  },
                  onError: (error) =>
                    toast.error(
                      error instanceof Error
                        ? error.message
                        : "Failed to connect PostHog"
                    ),
                });
              }}
              connectLabel="Connect"
              onDisconnect={() => {
                startOptimisticDisconnect("posthog");
                disconnectPosthogMcp.mutate(undefined, {
                  onSuccess: () => void invalidateIntegrationsStatus(),
                  onError: () => clearOptimisticDisconnect("posthog"),
                });
              }}
              connectDisabledReason={posthogConnectDisabledReason}
              disconnectDisabled={!canConnectOrgIntegrations}
              connectDisabled={!canConnectOrgIntegrations}
              disabledTooltip={posthogConnectDisabledReason}
            />
          </div>
          <IntegrationAccessControl
            integrationType="posthog"
            isConnected={posthogStatus.connected}
            canConfigure={canConfigureOrgIntegrations}
          />
        </CardContent>
      </Card>

      <Card
        className="border-border py-0"
        data-tour="connect-first-integration"
      >
        <CardContent className="p-0">
          <div className="flex items-center justify-between p-4">
            <div className="flex items-center gap-4">
              <div className="h-10 w-10 rounded-full bg-neutral-800 dark:bg-white flex items-center justify-center shadow-sm border border-border">
                <img
                  src="/slack-logo.png"
                  alt="Slack"
                  className="h-6 w-6 object-contain"
                />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">
                  Slack
                </span>
                <span className="text-xs text-muted-foreground">
                  {slackStatus?.connected && slackStatus.workspaceName
                    ? `Workspace: ${slackStatus.workspaceName}`
                    : "Share meeting insights and get AI-powered suggestions"}
                </span>
              </div>
            </div>
            <IntegrationButton
              isConnected={slackStatus?.connected ?? false}
              isLoading={false}
              isActionPending={isConnectingSlack || disconnectSlack.isPending}
              pendingAction={
                disconnectSlack.isPending && optimisticallyDisconnected.slack
                  ? "disconnect"
                  : isConnectingSlack
                    ? "connect"
                    : undefined
              }
              onConnect={() => {
                clearOptimisticDisconnect("slack");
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
                  onError: (err) =>
                    toast.error(
                      err instanceof Error
                        ? err.message
                        : "Failed to connect Slack"
                    ),
                });
                setTimeout(() => setIsConnectingSlack(false), 2500);
              }}
              onDisconnect={() => {
                startOptimisticDisconnect("slack");
                trackEvent(SLACK_EVENTS.DISCONNECTED, {});
                disconnectSlack.mutate(undefined, {
                  onSuccess: () => {
                    void invalidateIntegrationsStatus();
                  },
                  onError: () => {
                    clearOptimisticDisconnect("slack");
                  },
                });
              }}
              connectDisabledReason={
                !canUsePremiumIntegrations
                  ? premiumDisabledReason
                  : "Ask your admin to connect"
              }
              showDisabledConnectButton={!canUsePremiumIntegrations}
              disabledBadgeLabel={
                !canUsePremiumIntegrations
                  ? requiredIntegrationTierLabel
                  : undefined
              }
              disabledTooltip={
                !canUsePremiumIntegrations
                  ? `Upgrade to ${requiredIntegrationTierLabel}`
                  : undefined
              }
              upgradeLabel={!canUsePremiumIntegrations ? "Upgrade" : undefined}
              onUpgrade={!canUsePremiumIntegrations ? onOpenBilling : undefined}
              disconnectDisabled={!canConnectOrgIntegrations}
              connectDisabled={
                !canUsePremiumIntegrations || !canConnectOrgIntegrations
              }
            />
          </div>
          {slackStatus?.connected && (
            <div className="border-t border-border px-4 py-3">
              <label className="text-xs font-medium text-muted-foreground mb-2 block">
                Monitored channels
              </label>
              <SlackChannelPicker compact />
            </div>
          )}
          <IntegrationAccessControl
            integrationType="slack"
            isConnected={slackStatus?.connected ?? false}
            canConfigure={canConfigureOrgIntegrations}
          />
        </CardContent>
      </Card>
    </div>
  );
}
