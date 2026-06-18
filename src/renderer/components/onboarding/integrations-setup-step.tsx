import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowRight01Icon,
  CheckmarkSquare02Icon,
  LinerIcon,
} from "@hugeicons/core-free-icons";
import { useEffect, useState, useCallback } from "react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import {
  useLinearStatus,
  useConnectLinear,
  useLinearTeams,
  useSetLinearDefaultTeam,
} from "../../hooks/use-external-task-queries";
import { useSlackStatus, useConnectSlack } from "../../hooks/use-slack-queries";
import { useTeamsStatus, useConnectTeams } from "../../hooks/use-teams-queries";
import { toast } from "../../lib/toast";
import { useMyPermissions } from "../../hooks/use-org-settings";
import { SlackChannelPicker } from "../slack/slack-channel-picker";
import { TeamsChannelPicker } from "../teams/teams-channel-picker";

type ConnectionState = "loading" | "connected" | "disconnected" | "error";

interface IntegrationsSetupStepProps {
  onComplete: () => void;
  onSkip: () => void;
  isFinalizing: boolean;
  finalizingAction: "continue" | "skip" | null;
}

export function IntegrationsSetupStep({
  onComplete,
  onSkip,
  isFinalizing,
  finalizingAction,
}: IntegrationsSetupStepProps) {
  // Google Calendar state
  const [googleState, setGoogleState] = useState<ConnectionState>("loading");
  const [connectedEmail, setConnectedEmail] = useState<string | null>(null);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [outlookState, setOutlookState] =
    useState<ConnectionState>("loading");
  const [connectedOutlookEmail, setConnectedOutlookEmail] = useState<
    string | null
  >(null);
  const [isConnectingOutlook, setIsConnectingOutlook] = useState(false);

  // Linear integration
  const { data: linearStatus, isLoading: linearLoading } = useLinearStatus();
  const connectLinear = useConnectLinear();
  const { data: linearTeams, isLoading: teamsLoading } = useLinearTeams(
    linearStatus?.connected ?? false
  );
  const setDefaultTeam = useSetLinearDefaultTeam();

  // Slack integration
  const { data: slackStatus, isLoading: slackLoading } = useSlackStatus();
  const connectSlack = useConnectSlack();
  const [showSlackChannels, setShowSlackChannels] = useState(false);
  const [isConnectingSlack, setIsConnectingSlack] = useState(false);

  // Microsoft Teams integration
  const {
    data: teamsStatus,
    isLoading: teamsIntegrationLoading,
    refetch: refetchTeamsStatus,
  } = useTeamsStatus();
  const connectTeams = useConnectTeams();
  const [showTeamsChannels, setShowTeamsChannels] = useState(false);
  const [isConnectingTeams, setIsConnectingTeams] = useState(false);

  const [isConnectingLinear, setIsConnectingLinear] = useState(false);

  // Org integrations — only admins/owners can connect
  const { data: permissions } = useMyPermissions();
  const canConnectOrgIntegrations =
    permissions?.role === "admin" || permissions?.role === "owner";

  // Show team selector when connected but no team selected
  const showTeamSelector = linearStatus?.connected && !linearStatus?.teamId;

  const checkGoogleStatus = useCallback(async () => {
    try {
      const status = await window.collabute.googleCalendar.getStatus();
      if (status.connected) {
        setGoogleState("connected");
        setConnectedEmail(status.email ?? null);
      } else {
        setGoogleState("disconnected");
        setConnectedEmail(null);
      }
    } catch (error) {
      console.error("[Onboarding] Error checking Google status:", error);
      setGoogleState("error");
    }
  }, []);

  const checkOutlookStatus = useCallback(async () => {
    try {
      const status = await window.collabute.outlookCalendar.getStatus();
      if (status.connected) {
        setOutlookState("connected");
        setConnectedOutlookEmail(status.email ?? null);
      } else {
        setOutlookState("disconnected");
        setConnectedOutlookEmail(null);
      }
    } catch (error) {
      console.error("[Onboarding] Error checking Outlook status:", error);
      setOutlookState("error");
    }
  }, []);

  useEffect(() => {
    checkGoogleStatus();
    checkOutlookStatus();

    const unsubscribe = window.collabute.googleCalendar.onCallback((result) => {
      if (result.success) {
        setGoogleState("connected");
        setConnectedEmail(result.email ?? null);
      }
      setIsConnectingGoogle(false);
    });
    const unsubscribeOutlook = window.collabute.outlookCalendar.onCallback(
      (result) => {
        if (result.success) {
          setOutlookState("connected");
          setConnectedOutlookEmail(result.email ?? null);
        }
        setIsConnectingOutlook(false);
      }
    );
    const unsubscribeTeams = window.collabute.teams.onCallback((result) => {
      if (result.success) {
        toast.success("Microsoft Teams connected");
      } else {
        toast.error(result.error ?? "Microsoft Teams connection failed");
      }
      setIsConnectingTeams(false);
      void refetchTeamsStatus();
    });

    return () => {
      unsubscribe();
      unsubscribeOutlook();
      unsubscribeTeams();
    };
  }, [checkGoogleStatus, checkOutlookStatus, refetchTeamsStatus]);

  useEffect(() => {
    const handleFocus = () => {
      setTimeout(() => {
        checkGoogleStatus();
        checkOutlookStatus();
      }, 500);
    };

    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [checkGoogleStatus, checkOutlookStatus]);

  // Show Slack channels after connecting
  useEffect(() => {
    if (slackStatus?.connected && !showSlackChannels) {
      setShowSlackChannels(true);
    }
  }, [slackStatus?.connected, showSlackChannels]);

  // Show Teams channels after connecting
  useEffect(() => {
    if (teamsStatus?.connected && !showTeamsChannels) {
      setShowTeamsChannels(true);
    }
  }, [teamsStatus?.connected, showTeamsChannels]);

  const handleConnectGoogle = async () => {
    setIsConnectingGoogle(true);
    try {
      const result = await window.collabute.googleCalendar.connect();
      if (result.success) {
        setGoogleState("connected");
        setConnectedEmail(result.email ?? null);
      }
    } catch (error) {
      console.error("[Onboarding] Error connecting Google:", error);
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const handleConnectOutlook = async () => {
    setIsConnectingOutlook(true);
    let waitingForCallback = false;
    try {
      const result = await window.collabute.outlookCalendar.connect();
      if (result.success && result.pending) {
        waitingForCallback = true;
        return;
      }

      if (result.success) {
        setOutlookState("connected");
        setConnectedOutlookEmail(result.email ?? null);
      }
    } catch (error) {
      console.error("[Onboarding] Error connecting Outlook:", error);
    } finally {
      if (!waitingForCallback) {
        setIsConnectingOutlook(false);
      }
    }
  };

  const handleConnectSlack = () => {
    setIsConnectingSlack(true);
    connectSlack.mutate(undefined, {
      onSuccess: () => {
        toast.success("Slack connected");
      },
      onError: (err) =>
        toast.error(
          err instanceof Error ? err.message : "Failed to connect Slack"
        ),
      onSettled: () => setIsConnectingSlack(false),
    });
  };

  const handleConnectTeams = () => {
    setIsConnectingTeams(true);
    connectTeams.mutate(undefined, {
      onSuccess: () => {
        toast.success("Microsoft Teams connected");
      },
      onError: (err) =>
        toast.error(
          err instanceof Error
            ? err.message
            : "Failed to connect Microsoft Teams"
        ),
      onSettled: () => setIsConnectingTeams(false),
    });
  };

  return (
    <div className="flex flex-col gap-4 max-w-md mx-auto w-full">
      <div className="mb-1">
        <h2 className="text-xl font-semibold text-foreground mb-1">
          Connect your tools
        </h2>
      </div>

      {/* Google Calendar - Inline */}
      <div className="flex items-center gap-3 py-2">
        <div className="h-8 w-8 rounded-full bg-white flex items-center justify-center shadow-sm shrink-0">
          <img
            src="/google-calendar-logo.png"
            alt="Google Calendar"
            className="h-5 w-5 object-contain"
          />
        </div>
        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">Google Calendar</span>
            {googleState === "connected" && (
              <Badge
                variant="secondary"
                className="bg-primary/15 text-primary border-0 gap-1 text-xs"
              >
                <HugeiconsIcon icon={CheckmarkSquare02Icon} className="h-3.5 w-3.5" />
                Connected
              </Badge>
            )}
          </div>
          <span className="text-xs text-muted-foreground truncate">
            {googleState === "connected"
              ? `Calendar connected (${connectedEmail})`
              : "Read upcoming calendar events for reminders"}
          </span>
        </div>
        {googleState !== "connected" && (
          <Button
            onClick={handleConnectGoogle}
            disabled={isConnectingGoogle || googleState === "loading"}
            size="sm"
            className="shrink-0"
          >
            {isConnectingGoogle || googleState === "loading" ? (
              <>
                <HugeiconsIcon icon={LinerIcon} className="animate-spin mr-1.5" />
                Connecting...
              </>
            ) : (
              "Connect"
            )}
          </Button>
        )}
      </div>

      {/* Outlook Calendar - Inline */}
      <div className="flex items-center gap-3 py-2">
        <div className="h-8 w-8 rounded-full bg-white flex items-center justify-center shadow-sm shrink-0">
          <img
            src="/Microsoft_Outlook-Logo.wine-4240596842.png"
            alt="Outlook Calendar"
            className="h-5 w-5 object-contain"
          />
        </div>
        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">Outlook Calendar</span>
            {outlookState === "connected" && (
              <Badge
                variant="secondary"
                className="bg-primary/15 text-primary border-0 gap-1 text-xs"
              >
                <HugeiconsIcon icon={CheckmarkSquare02Icon} className="h-3.5 w-3.5" />
                Connected
              </Badge>
            )}
          </div>
          <span className="text-xs text-muted-foreground truncate">
            {outlookState === "connected"
              ? `Calendar connected (${connectedOutlookEmail})`
              : "Read and write Outlook calendar events"}
          </span>
        </div>
        {outlookState !== "connected" && (
          <Button
            onClick={handleConnectOutlook}
            disabled={isConnectingOutlook || outlookState === "loading"}
            size="sm"
            className="shrink-0"
          >
            {isConnectingOutlook || outlookState === "loading" ? (
              <>
                <HugeiconsIcon icon={LinerIcon} className="animate-spin mr-1.5" />
                Connecting...
              </>
            ) : (
              "Connect"
            )}
          </Button>
        )}
      </div>

      {/* Linear - Inline */}
      <div className="flex items-center gap-3 py-2">
        <div className="h-8 w-8 rounded-full bg-white flex items-center justify-center shadow-sm shrink-0">
          <img
            src="/linear-dark.webp"
            alt="Linear"
            className="h-5 w-5 object-contain block dark:hidden"
          />
          <img
            src="/linear-icon.png"
            alt="Linear"
            className="h-5 w-5 object-contain hidden dark:block"
          />
        </div>
        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">Linear</span>
            {linearStatus?.connected && (
              <Badge
                variant="secondary"
                className="bg-primary/15 text-primary border-0 gap-1 text-xs"
              >
                <HugeiconsIcon icon={CheckmarkSquare02Icon} className="h-3.5 w-3.5" />
                Connected
              </Badge>
            )}
          </div>
          <span className="text-xs text-muted-foreground truncate">
            {linearStatus?.connected && linearStatus.teamName
              ? `Team: ${linearStatus.teamName}`
              : linearStatus?.connected
                ? "Select a team to sync tasks"
                : "Sync tasks and create issues from meetings"}
          </span>
        </div>
        {!linearStatus?.connected &&
          (canConnectOrgIntegrations ? (
            <Button
              onClick={() => {
                setIsConnectingLinear(true);
                connectLinear.mutate(undefined, {
                  onSuccess: () => {
                    toast.success("Linear connected � syncing your tasks...");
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
              disabled={isConnectingLinear || linearLoading}
              size="sm"
              className="shrink-0"
            >
              {isConnectingLinear || linearLoading ? (
                <>
                  <HugeiconsIcon icon={LinerIcon} className="animate-spin mr-1.5" />
                  Connecting...
                </>
              ) : (
                "Connect"
              )}
            </Button>
          ) : (
            <span className="text-xs text-muted-foreground">
              Ask your admin to connect
            </span>
          ))}
      </div>

      {/* Team selector - shown when connected but no team selected */}
      {showTeamSelector && (
        <div className="ml-11 pt-2 pb-1">
          <label className="text-xs font-medium text-muted-foreground mb-2 block">
            Select a team to sync{" "}
            <span className="text-muted-foreground/60">(optional)</span>
          </label>
          {teamsLoading ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <HugeiconsIcon icon={LinerIcon} className="animate-spin" />
              Loading teams...
            </div>
          ) : linearTeams && linearTeams.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {linearTeams.map((team) => (
                <Button
                  key={team.id}
                  variant="outline"
                  size="xs"
                  onClick={() => setDefaultTeam.mutate(team.id)}
                  disabled={setDefaultTeam.isPending}
                >
                  {setDefaultTeam.isPending ? (
                    <HugeiconsIcon icon={LinerIcon} className="animate-spin mr-1" />
                  ) : null}
                  {team.name} ({team.key})
                </Button>
              ))}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">
              No teams found
            </span>
          )}
        </div>
      )}

      <div className="flex items-center gap-3 py-2">
        <div className="h-8 w-8 rounded-full bg-white flex items-center justify-center shadow-sm shrink-0">
          <img
            src="/slack-logo.png"
            alt="Slack"
            className="h-5 w-5 object-contain"
          />
        </div>
        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">Slack</span>
            {slackStatus?.connected && (
              <Badge
                variant="secondary"
                className="bg-primary/15 text-primary border-0 gap-1 text-xs"
              >
                <HugeiconsIcon icon={CheckmarkSquare02Icon} className="h-3.5 w-3.5" />
                Connected
              </Badge>
            )}
          </div>
          <span className="text-xs text-muted-foreground truncate">
            {slackStatus?.connected && slackStatus.workspaceName
              ? `Workspace: ${slackStatus.workspaceName}`
              : "Share meeting insights and get AI-powered suggestions"}
          </span>
        </div>
        {!slackStatus?.connected &&
          (canConnectOrgIntegrations ? (
            <Button
              onClick={handleConnectSlack}
              disabled={isConnectingSlack || slackLoading}
              size="sm"
              className="shrink-0"
            >
              {isConnectingSlack || slackLoading ? (
                <>
                  <HugeiconsIcon icon={LinerIcon} className="animate-spin mr-1.5" />
                  Connecting...
                </>
              ) : (
                "Connect"
              )}
            </Button>
          ) : (
            <span className="text-xs text-muted-foreground">
              Ask your admin to connect
            </span>
          ))}
      </div>

      {showSlackChannels && slackStatus?.connected && (
        <div className="ml-11 pt-2 pb-1">
          <label className="text-xs font-medium text-muted-foreground mb-2 block">
            Choose channels to monitor{" "}
            <span className="text-muted-foreground/60">(optional)</span>
          </label>
          <p className="text-xs text-muted-foreground mb-2">
            Collabute will watch these channels for tasks, decisions, and action
            items. You can skip this and set it up later.
          </p>
          <SlackChannelPicker />
        </div>
      )}

      <div className="flex items-center gap-3 py-2">
        <div className="h-8 w-8 rounded-full bg-white flex items-center justify-center shadow-sm shrink-0">
          <img
            src="/teams-logo.png"
            alt="Microsoft Teams"
            className="h-5 w-5 object-contain"
          />
        </div>
        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">Microsoft Teams</span>
            {teamsStatus?.connected && (
              <Badge
                variant="secondary"
                className="bg-primary/15 text-primary border-0 gap-1 text-xs"
              >
                <HugeiconsIcon icon={CheckmarkSquare02Icon} className="h-3.5 w-3.5" />
                Connected
              </Badge>
            )}
          </div>
          <span className="text-xs text-muted-foreground truncate">
            {teamsStatus?.connected && teamsStatus.tenantName
              ? `Tenant: ${teamsStatus.tenantName}`
              : "Share meeting insights and get AI-powered suggestions"}
          </span>
        </div>
        {!teamsStatus?.connected &&
          (canConnectOrgIntegrations ? (
            <Button
              onClick={handleConnectTeams}
              disabled={isConnectingTeams || teamsIntegrationLoading}
              size="sm"
              className="shrink-0"
            >
              {isConnectingTeams || teamsIntegrationLoading ? (
                <>
                  <HugeiconsIcon icon={LinerIcon} className="animate-spin mr-1.5" />
                  Connecting...
                </>
              ) : (
                "Connect"
              )}
            </Button>
          ) : (
            <span className="text-xs text-muted-foreground">
              Ask your admin to connect
            </span>
          ))}
      </div>

      {showTeamsChannels && teamsStatus?.connected && (
        <div className="ml-11 pt-2 pb-1">
          <label className="text-xs font-medium text-muted-foreground mb-2 block">
            Choose channels to monitor{" "}
            <span className="text-muted-foreground/60">(optional)</span>
          </label>
          <p className="text-xs text-muted-foreground mb-2">
            Collabute will watch these channels for tasks, decisions, and action
            items. You can skip this and set it up later.
          </p>
          <TeamsChannelPicker />
        </div>
      )}

      {/* What Collabute does with integrations */}
      <div className="flex flex-col gap-1.5 text-xs text-muted-foreground pt-1">
        <p className="font-medium text-foreground text-xs">
          What Collabute does with your connected accounts:
        </p>
        <ul className="list-disc pl-4 space-y-0.5">
          <li>Syncs calendar events for meeting context</li>
          <li>Monitors Slack and Teams channels for task-related messages</li>
          <li>Creates Linear issues from meeting decisions</li>
          <li>Never modifies your Google Calendar events</li>
        </ul>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-between pt-1">
        <Button
          variant="ghost"
          size="sm"
          type="button"
          onClick={onSkip}
          disabled={isFinalizing}
        >
          {finalizingAction === "skip" ? (
            <>
              <HugeiconsIcon icon={LinerIcon} className="animate-spin mr-1.5" />
              Skipping for now...
            </>
          ) : (
            "Skip for now"
          )}
        </Button>
        <Button type="button" onClick={onComplete} disabled={isFinalizing}>
          {finalizingAction === "continue" ? (
            <>
              <HugeiconsIcon icon={LinerIcon} className="animate-spin mr-1.5" />
              Opening app...
            </>
          ) : (
            <>
              Continue
              <HugeiconsIcon icon={ArrowRight01Icon} className="h-4 w-4 ml-1.5" />
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
