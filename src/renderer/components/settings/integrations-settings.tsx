import { useEffect, useState, useCallback } from "react";
import { Loader2, Check, X, RefreshCw } from "lucide-react";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";

type ConnectionState = "loading" | "connected" | "disconnected" | "error";

export function IntegrationsSettings() {
  const [connectionState, setConnectionState] =
    useState<ConnectionState>("loading");
  const [connectedEmail, setConnectedEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);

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

    try {
      const result = await window.collabute.googleCalendar.connect();
      if (result.success) {
        setConnectionState("connected");
        setConnectedEmail(result.email ?? null);
      } else {
        setErrorMessage(result.error ?? "Failed to connect");
      }
    } catch (error) {
      console.error("[Integrations] Error connecting:", error);
      setErrorMessage("Failed to connect to Google");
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
          onClick={checkStatus}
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

      {/* Info text */}
      <p className="text-xs text-muted-foreground">
        Connect your Google account to sync calendar events and access email context for better meeting insights.
      </p>
    </div>
  );
}
