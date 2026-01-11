import { useEffect, useState, useCallback } from "react";
import { Loader2, AlertCircle, Building2 } from "lucide-react";
// @ts-expect-error - WorkOS widgets types require bundler module resolution
import { WorkOsWidgets, Pipes } from "@workos-inc/widgets";
// Import Radix UI themes CSS (required by WorkOS widgets)
import "@radix-ui/themes/styles.css";
// Import WorkOS widgets styles (for icons and dropdowns)
import { Card, CardContent } from "../ui/card";
import { Alert, AlertDescription, AlertTitle } from "../ui/alert";
import type { WidgetTokenErrorCode } from "../../../shared/types/preload";

type WidgetState =
  | "loading"
  | "ready"
  | "error"
  | "unauthenticated"
  | "no_organization";

type ErrorCode = WidgetTokenErrorCode;

export function IntegrationsSettings() {
  const [widgetState, setWidgetState] = useState<WidgetState>("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null);

  // Check authentication and organization status on mount
  useEffect(() => {
    const checkAuthAndOrg = async () => {
      const isAuthenticated = await window.collabute.auth.isAuthenticated();
      if (!isAuthenticated) {
        setWidgetState("unauthenticated");
        return;
      }

      // Refresh session first to ensure we have a valid token
      await window.collabute.auth.refreshSession();

      // Now fetch widget token with fresh session
      const result = await window.collabute.widgets.getToken();
      if (!result.success) {
        const code = (result as { code?: string }).code as
          | ErrorCode
          | undefined;
        if (code === "NO_ORGANIZATION") {
          setWidgetState("no_organization");
          setErrorMessage(result.error ?? "Organization required");
          setErrorCode("NO_ORGANIZATION");
        } else if (code === "REAUTH_REQUIRED") {
          setWidgetState("error");
          setErrorMessage(
            result.error ??
              "Please sign out and sign in again to enable calendar integration."
          );
          setErrorCode("REAUTH_REQUIRED");
        } else if (code === "INVALID_TOKEN" || code === "NOT_AUTHENTICATED") {
          // User is authenticated locally but widget token failed
          // This indicates a session sync issue, not that user needs to sign in
          setWidgetState("error");
          setErrorMessage(
            "Unable to load integrations. Please try refreshing or sign out and back in."
          );
          setErrorCode("REAUTH_REQUIRED");
        } else {
          setWidgetState("error");
          setErrorMessage(result.error ?? "Failed to initialize");
          setErrorCode(code ?? "UNKNOWN");
        }
        return;
      }

      setWidgetState("ready");
    };
    checkAuthAndOrg();
  }, []);

  // Function to fetch widget token - passed to Pipes component
  const getWidgetToken = useCallback(async (): Promise<string> => {
    const result = await window.collabute.widgets.getToken();
    if (!result.success || !result.token) {
      const code = (result as { code?: string }).code as ErrorCode | undefined;
      setErrorMessage(result.error ?? "Failed to get widget token");
      setErrorCode(code ?? "UNKNOWN");
      if (code === "NO_ORGANIZATION") {
        setWidgetState("no_organization");
      } else {
        setWidgetState("error");
      }
      throw new Error(result.error ?? "Failed to get widget token");
    }
    return result.token;
  }, []);

  if (widgetState === "loading") {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (widgetState === "unauthenticated") {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Integrations
          </h3>
          <p className="text-sm text-muted-foreground">
            Connect third-party services to enhance your experience
          </p>
        </div>
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Please sign in to manage your integrations.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (widgetState === "no_organization") {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Integrations
          </h3>
          <p className="text-sm text-muted-foreground">
            Connect third-party services to enhance your experience
          </p>
        </div>
        <Card className="border-border">
          <CardContent className="p-6">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                <Building2 className="h-6 w-6 text-muted-foreground" />
              </div>
              <div className="flex flex-col gap-2">
                <h3 className="font-medium text-foreground">
                  Organization Required
                </h3>
                <p className="text-sm text-muted-foreground max-w-md">
                  Calendar integration requires organization membership. This
                  feature will be available once your account is associated with
                  an organization.
                </p>
              </div>
              <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                <p>Need help? Contact support to set up your organization.</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (widgetState === "error") {
    // Special handling for REAUTH_REQUIRED - show a friendlier message with sign out option
    if (errorCode === "REAUTH_REQUIRED") {
      return (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Integrations
            </h3>
            <p className="text-sm text-muted-foreground">
              Connect third-party services to enhance your experience
            </p>
          </div>
          <Card className="border-border">
            <CardContent className="p-6">
              <div className="flex flex-col items-center text-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10">
                  <AlertCircle className="h-6 w-6 text-amber-500" />
                </div>
                <div className="flex flex-col gap-2">
                  <h3 className="font-medium text-foreground">
                    Re-authentication Required
                  </h3>
                  <p className="text-sm text-muted-foreground max-w-md">
                    To enable calendar integration, please sign out and sign in
                    again. This is a one-time step to update your session.
                  </p>
                </div>
                <button
                  onClick={() => window.collabute.auth.logout()}
                  className="px-4 py-2 text-sm font-medium rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  Sign Out
                </button>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Integrations
          </h3>
          <p className="text-sm text-muted-foreground">
            Connect third-party services to enhance your experience
          </p>
        </div>
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>
            {errorMessage ?? "Failed to load integrations. Please try again."}
            {errorCode && errorCode !== "UNKNOWN" && (
              <span className="block mt-1 text-xs opacity-70">
                Error code: {errorCode}
              </span>
            )}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          Integrations
        </h3>
        <p className="text-sm text-muted-foreground">
          Connect third-party services to enhance your experience
        </p>
      </div>

      {/* WorkOS Pipes Widget - handles its own UI */}
      <WorkOsWidgets
        theme={{
          appearance: "dark",
          accentColor: "iris",
          radius: "medium",
        }}
      >
        <Pipes authToken={getWidgetToken} />
      </WorkOsWidgets>
    </div>
  );
}
