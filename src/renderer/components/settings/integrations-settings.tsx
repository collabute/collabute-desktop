import { useEffect, useState, useCallback } from "react";
import { Loader2, Check, X, RefreshCw } from "lucide-react";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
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
import { INTEGRATION_EVENTS, LINEAR_EVENTS, SLACK_EVENTS } from "../../lib/analytics/events";

type ConnectionState = "loading" | "connected" | "disconnected" | "error";

export function IntegrationsSettings() {
  // Google Calendar state
  const [connectionState, setConnectionState] =
    useState<ConnectionState>("loading");
  const [connectedEmail, setConnectedEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  // Linear integration
  const { data: linearStatus, isLoading: linearLoading, refetch: refetchLinear } = useLinearStatus();
  const connectLinear = useConnectLinear();
  const disconnectLinear = useDisconnectLinear();
  const { data: linearTeams, isLoading: teamsLoading } = useLinearTeams();
  const setDefaultTeam = useSetLinearDefaultTeam();

  // Slack integration
  const { data: slackStatus, isLoading: slackLoading, refetch: refetchSlack } = useSlackStatus();
  const connectSlack = useConnectSlack();
  const disconnectSlack = useDisconnectSlack();

  // Show team selector when connected but no team selected
  const showTeamSelector = linearStatus?.connected && !linearStatus?.teamId;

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
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Section Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          Connected Services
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
          <RefreshCw className="h-3 w-3" />
          Refresh
        </button>
      </div>

      {/* Error Message */}
      {errorMessage && (
        <div className="flex items-center gap-2 px-3 py-2 text-sm text-destructive bg-destructive/10 rounded-lg border border-destructive/20">
          <X className="h-4 w-4 shrink-0" />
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
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-foreground">
                    Google
                  </span>
                  {connectionState === "connected" && (
                    <Badge
                      variant="secondary"
                      className="bg-primary/15 text-primary border-0 gap-1"
                    >
                      <Check className="h-3 w-3" />
                      Connected
                    </Badge>
                  )}
                </div>
                <span className="text-xs text-muted-foreground">
                  {connectionState === "connected"
                    ? `Calendar & Gmail (${connectedEmail})`
                    : "Calendar events and email context"}
                </span>
              </div>
            </div>

            {/* Action */}
            {connectionState === "connected" ? (
              <Button
                variant="outline"
                size="sm"
                onClick={handleDisconnect}
                disabled={isDisconnecting}
                className="hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive"
              >
                {isDisconnecting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Disconnecting
                  </>
                ) : (
                  "Disconnect"
                )}
              </Button>
            ) : (
              <Button
                variant="default"
                size="sm"
                onClick={handleConnect}
                disabled={isConnecting}
              >
                {isConnecting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Connecting
                  </>
                ) : (
                  "Connect"
                )}
              </Button>
            )}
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
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-foreground">
                    Linear
                  </span>
                  {linearStatus?.connected && (
                    <Badge
                      variant="secondary"
                      className="bg-primary/15 text-primary border-0 gap-1"
                    >
                      <Check className="h-3 w-3" />
                      Connected
                    </Badge>
                  )}
                </div>
                <span className="text-xs text-muted-foreground">
                  {linearStatus?.connected && linearStatus.teamName
                    ? `Team: ${linearStatus.teamName}`
                    : linearStatus?.connected
                      ? "Select a team to sync tasks"
                      : "Sync tasks and create issues from meetings"}
                </span>
              </div>
            </div>

            {/* Action */}
            {linearLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            ) : linearStatus?.connected ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  disconnectLinear.mutate();
                }}
                disabled={disconnectLinear.isPending}
                className="hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive"
              >
                {disconnectLinear.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Disconnecting
                  </>
                ) : (
                  "Disconnect"
                )}
              </Button>
            ) : (
              <Button
                variant="default"
                size="sm"
                onClick={() => {
                  trackEvent(INTEGRATION_EVENTS.CLICKED_CONNECT, {
                    integrationType: "linear",
                  });
                  trackEvent(INTEGRATION_EVENTS.STARTED_AUTH, {
                    integrationType: "linear",
                  });
                  connectLinear.mutate();
                }}
                disabled={connectLinear.isPending}
              >
                {connectLinear.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Connecting
                  </>
                ) : (
                  "Connect"
                )}
              </Button>
            )}
          </div>

          {/* Team selector - shown when connected but no team selected */}
          {showTeamSelector && (
            <div className="border-t border-border px-4 py-3">
              <label className="text-xs font-medium text-muted-foreground mb-2 block">
                Select a team to sync
              </label>
              {teamsLoading ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading teams...
                </div>
              ) : linearTeams && linearTeams.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {linearTeams.map((team) => (
                    <Button
                      key={team.id}
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        trackEvent(LINEAR_EVENTS.TEAM_SELECTED, {
                          teamId: team.id,
                          teamName: team.name,
                        });
                        setDefaultTeam.mutate(team.id);
                      }}
                      disabled={setDefaultTeam.isPending}
                      className="text-xs"
                    >
                      {setDefaultTeam.isPending ? (
                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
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
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-foreground">
                    Slack
                  </span>
                  {slackStatus?.connected && (
                    <Badge
                      variant="secondary"
                      className="bg-primary/15 text-primary border-0 gap-1"
                    >
                      <Check className="h-3 w-3" />
                      Connected
                    </Badge>
                  )}
                </div>
                <span className="text-xs text-muted-foreground">
                  {slackStatus?.connected && slackStatus.workspaceName
                    ? `Workspace: ${slackStatus.workspaceName}`
                    : "Share meeting insights and get AI-powered suggestions"}
                </span>
              </div>
            </div>

            {/* Action */}
            {slackLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            ) : slackStatus?.connected ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  trackEvent(SLACK_EVENTS.DISCONNECTED, {});
                  disconnectSlack.mutate();
                }}
                disabled={disconnectSlack.isPending}
                className="hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive"
              >
                {disconnectSlack.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Disconnecting
                  </>
                ) : (
                  "Disconnect"
                )}
              </Button>
            ) : (
              <Button
                variant="default"
                size="sm"
                onClick={() => {
                  trackEvent(INTEGRATION_EVENTS.CLICKED_CONNECT, {
                    integrationType: "slack",
                  });
                  trackEvent(INTEGRATION_EVENTS.STARTED_AUTH, {
                    integrationType: "slack",
                  });
                  connectSlack.mutate();
                }}
                disabled={connectSlack.isPending}
              >
                {connectSlack.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Connecting
                  </>
                ) : (
                  "Connect"
                )}
              </Button>
            )}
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
        Connect your accounts to sync calendar events, email context, and task management for better meeting insights.
      </p>
    </div>
  );
}
