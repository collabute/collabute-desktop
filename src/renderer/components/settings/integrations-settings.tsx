import { useEffect, useState, useCallback } from "react";
import {
  SpinnerIcon,
  CheckIcon,
  XIcon,
  ArrowsCounterClockwiseIcon,
} from "@phosphor-icons/react";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import {
  useLinearStatus,
  useConnectLinear,
  useDisconnectLinear,
  useLinearTeams,
  useSetLinearDefaultTeam,
} from "../../hooks/use-external-task-queries";
import {
  useSlackStatus,
  useConnectSlack,
  useDisconnectSlack,
} from "../../hooks/use-slack-queries";
import { SlackChannelPicker } from "../slack/slack-channel-picker";
import { trackEvent } from "../../lib/analytics/tracker";
import {
  INTEGRATION_EVENTS,
  LINEAR_EVENTS,
  SLACK_EVENTS,
} from "../../lib/analytics/events";

type ConnectionState = "loading" | "connected" | "disconnected" | "error";

type IntegrationButtonProps = {
  isConnected: boolean;
  isLoading: boolean;
  isActionPending: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
};

/** Single button that shows Connect / Connected (green) / Disconnect? (red on hover) */
function IntegrationButton({
  isConnected,
  isLoading,
  isActionPending,
  onConnect,
  onDisconnect,
}: IntegrationButtonProps) {
  const [isHovered, setIsHovered] = useState(false);

  if (isLoading) {
    return (
      <SpinnerIcon
        weight="fill"
        className="h-4 w-4 animate-spin text-muted-foreground"
      />
    );
  }

  if (!isConnected) {
    return (
      <Button
        variant="default"
        size="sm"
        onClick={onConnect}
        disabled={isActionPending}
      >
        {isActionPending ? (
          <>
            <SpinnerIcon
              weight="fill"
              className="h-3.5 w-3.5 animate-spin mr-1.5"
            />
            Connecting
          </>
        ) : (
          "Connect"
        )}
      </Button>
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
      className={`min-w-[120px] justify-center transition-colors ${
        isActionPending
          ? ""
          : isHovered
            ? "border-destructive/50 bg-destructive/10 text-destructive"
            : "border-green-500/30 bg-green-500/10 text-green-600"
      }`}
    >
      {isActionPending ? (
        <>
          <SpinnerIcon
            weight="fill"
            className="h-3.5 w-3.5 animate-spin mr-1.5"
          />
          Disconnecting
        </>
      ) : isHovered ? (
        <>
          <XIcon />
          Disconnect?
        </>
      ) : (
        <>
          <CheckIcon />
          Connected
        </>
      )}
    </Button>
  );
}

export function IntegrationsSettings() {
  // Google Calendar state
  const [connectionState, setConnectionState] =
    useState<ConnectionState>("loading");
  const [connectedEmail, setConnectedEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  // Linear integration
  const {
    data: linearStatus,
    isLoading: linearLoading,
    refetch: refetchLinear,
  } = useLinearStatus();
  const connectLinear = useConnectLinear();
  const disconnectLinear = useDisconnectLinear();
  const linearConnected = linearStatus?.connected ?? false;
  const {
    data: linearTeams,
    isLoading: teamsLoading,
    isError: teamsError,
    refetch: refetchTeams,
  } = useLinearTeams(linearConnected);
  const setDefaultTeam = useSetLinearDefaultTeam();

  // Slack integration
  const {
    data: slackStatus,
    isLoading: slackLoading,
    refetch: refetchSlack,
  } = useSlackStatus();
  const connectSlack = useConnectSlack();
  const disconnectSlack = useDisconnectSlack();

  const checkStatus = useCallback(async () => {
    try {
      const status = await window.collabute.googleCalendar.getStatus();
      if (status.connected) {
        setConnectionState("connected");
        setConnectedEmail(status.email ?? null);
      } else {
        setConnectionState("disconnected");
        setConnectedEmail(null);
      }
      setErrorMessage(null);
    } catch (error) {
      console.error("[Integrations] Error checking status:", error);
      setConnectionState("error");
      setErrorMessage("Failed to check connection status");
    }
  }, []);

  useEffect(() => {
    checkStatus();

    const unsubscribe = window.collabute.googleCalendar.onCallback((result) => {
      if (result.success) {
        setConnectionState("connected");
        setConnectedEmail(result.email ?? null);
        setErrorMessage(null);
      } else {
        setErrorMessage(result.error ?? "Connection failed");
      }
      setIsConnecting(false);
    });

    return () => {
      unsubscribe();
    };
  }, [checkStatus]);

  useEffect(() => {
    const handleFocus = () => {
      setTimeout(() => {
        checkStatus();
      }, 500);
    };

    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [checkStatus]);

  const handleConnect = async () => {
    setIsConnecting(true);
    setErrorMessage(null);
    trackEvent(INTEGRATION_EVENTS.STARTED_AUTH, {
      integrationType: "google_calendar",
    });

    try {
      const result = await window.collabute.googleCalendar.connect();
      if (result.success) {
        setConnectionState("connected");
        setConnectedEmail(result.email ?? null);
        trackEvent(INTEGRATION_EVENTS.CONNECTED_GOOGLE_CALENDAR, {
          email: result.email,
        });
        trackEvent(INTEGRATION_EVENTS.COMPLETED_SETUP, {
          integrationType: "google_calendar",
        });
      } else {
        setErrorMessage(result.error ?? "Failed to connect");
        trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
          integrationType: "google_calendar",
          errorMessage: result.error,
        });
      }
    } catch (error) {
      console.error("[Integrations] Error connecting:", error);
      setErrorMessage("Failed to connect to Google");
      trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
        integrationType: "google_calendar",
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    setIsDisconnecting(true);
    setErrorMessage(null);

    try {
      const result = await window.collabute.googleCalendar.disconnect();
      if (result.success) {
        setConnectionState("disconnected");
        setConnectedEmail(null);
      } else {
        setErrorMessage("Failed to disconnect");
      }
    } catch (error) {
      console.error("[Integrations] Error disconnecting:", error);
      setErrorMessage("Failed to disconnect");
    } finally {
      setIsDisconnecting(false);
    }
  };

  if (connectionState === "loading") {
    return (
      <div className="flex items-center justify-center py-12">
        <SpinnerIcon className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Section Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          Integrations
        </h3>
        <button
          type="button"
          onClick={() => {
            checkStatus();
            refetchLinear();
            refetchSlack();
          }}
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
          title="Refresh status"
        >
          <ArrowsCounterClockwiseIcon weight="fill" className="h-3 w-3" />
          Refresh
        </button>
      </div>

      {/* Error Message */}
      {errorMessage && (
        <div className="flex items-center gap-2 px-3 py-2 text-sm text-destructive bg-destructive/10 rounded-lg border border-destructive/20">
          <XIcon weight="fill" className="h-4 w-4 shrink-0" />
          {errorMessage}
        </div>
      )}

      {/* Google Integration Card */}
      <Card className="border-border">
        <CardContent className="p-0">
          <div className="flex items-center justify-between p-4">
            <div className="flex items-center gap-4">
              {/* Logos - overlapping with white circular backgrounds */}
              <div className="flex items-center">
                <div className="h-10 w-10 rounded-full bg-white flex items-center justify-center shadow-sm">
                  <img
                    src="/google-calendar-logo.png"
                    alt="Google Calendar"
                    className="h-6 w-6 object-contain"
                  />
                </div>
                <div className="h-10 w-10 rounded-full bg-white flex items-center justify-center shadow-sm -ml-5">
                  <img
                    src="/gmail-logo.webp"
                    alt="Gmail"
                    className="h-6 w-6 object-contain"
                  />
                </div>
              </div>

              {/* Info */}
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">
                  Google
                </span>
                <span className="text-xs text-muted-foreground">
                  {connectionState === "connected"
                    ? `Calendar & Gmail (${connectedEmail})`
                    : "Calendar events and email context"}
                </span>
              </div>
            </div>

            <IntegrationButton
              isConnected={connectionState === "connected"}
              isLoading={false}
              isActionPending={isConnecting || isDisconnecting}
              onConnect={handleConnect}
              onDisconnect={handleDisconnect}
            />
          </div>
        </CardContent>
      </Card>

      {/* Linear Integration Card */}
      <Card className="border-border">
        <CardContent className="p-0">
          <div className="flex items-center justify-between p-4">
            <div className="flex items-center gap-4">
              {/* Linear Logo */}
              <div className="h-10 w-10 rounded-full bg-white flex items-center justify-center shadow-sm">
                <img
                  src="/linear-icon.png"
                  alt="Linear"
                  className="h-6 w-6 object-contain"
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

            {linearConnected && !linearStatus?.teamId ? (
              <span className="text-xs font-medium text-amber-600 bg-amber-500/10 border border-amber-500/30 px-3 py-1.5 rounded-md">
                Select team below
              </span>
            ) : (
              <IntegrationButton
                isConnected={linearConnected}
                isLoading={linearLoading}
                isActionPending={
                  connectLinear.isPending || disconnectLinear.isPending
                }
                onConnect={() => {
                  trackEvent(INTEGRATION_EVENTS.CLICKED_CONNECT, {
                    integrationType: "linear",
                  });
                  trackEvent(INTEGRATION_EVENTS.STARTED_AUTH, {
                    integrationType: "linear",
                  });
                  connectLinear.mutate();
                }}
                onDisconnect={() => {
                  disconnectLinear.mutate();
                }}
              />
            )}
          </div>

          {/* Team selector - always visible when connected */}
          {linearConnected && (
            <div className="border-t border-border px-4 py-3">
              <label className="text-xs font-medium text-muted-foreground mb-2 block">
                Default team
              </label>
              {teamsLoading ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <SpinnerIcon className="h-3.5 w-3.5 animate-spin" />
                  Loading teams...
                </div>
              ) : teamsError ? (
                <div className="flex items-center gap-2 text-xs text-destructive">
                  <XIcon className="h-3.5 w-3.5" />
                  <span>Failed to load teams</span>
                  <button
                    type="button"
                    onClick={() => refetchTeams()}
                    className="underline hover:no-underline"
                  >
                    Retry
                  </button>
                </div>
              ) : linearTeams && linearTeams.length > 0 ? (
                <Select
                  value={linearStatus?.teamId ?? undefined}
                  onValueChange={(teamId) => {
                    const team = linearTeams.find((t) => t.id === teamId);
                    trackEvent(LINEAR_EVENTS.TEAM_SELECTED, {
                      teamId,
                      teamName: team?.name,
                    });
                    setDefaultTeam.mutate(teamId);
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
              ) : (
                <span className="text-xs text-muted-foreground">
                  No teams found in your Linear workspace
                </span>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Slack Integration Card */}
      <Card className="border-border">
        <CardContent className="p-0">
          <div className="flex items-center justify-between p-4">
            <div className="flex items-center gap-4">
              {/* Slack Logo */}
              <div className="h-10 w-10 rounded-full bg-white flex items-center justify-center shadow-sm">
                <img
                  src="/slack-logo.png"
                  alt="Slack"
                  className="h-6 w-6 object-contain"
                />
              </div>

              {/* Info */}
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
              isLoading={slackLoading}
              isActionPending={
                connectSlack.isPending || disconnectSlack.isPending
              }
              onConnect={() => {
                trackEvent(INTEGRATION_EVENTS.CLICKED_CONNECT, {
                  integrationType: "slack",
                });
                trackEvent(INTEGRATION_EVENTS.STARTED_AUTH, {
                  integrationType: "slack",
                });
                connectSlack.mutate();
              }}
              onDisconnect={() => {
                trackEvent(SLACK_EVENTS.DISCONNECTED, {});
                disconnectSlack.mutate();
              }}
            />
          </div>

          {/* Channel picker - shown when Slack is connected */}
          {slackStatus?.connected && (
            <div className="border-t border-border px-4 py-3">
              <label className="text-xs font-medium text-muted-foreground mb-2 block">
                Monitored channels
              </label>
              <SlackChannelPicker compact />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Info text */}
      <p className="text-xs text-muted-foreground">
        Connect your accounts to sync calendar events, email context, and task
        management for better meeting insights.
      </p>
    </div>
  );
}
