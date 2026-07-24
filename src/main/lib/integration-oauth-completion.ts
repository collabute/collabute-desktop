export type DesktopOAuthProvider = "linear" | "slack";

export interface IntegrationOAuthCompletion {
  provider: DesktopOAuthProvider;
  success: boolean;
  error: string | undefined;
}

const ERROR_COPY: Record<DesktopOAuthProvider, Record<string, string>> = {
  linear: {
    workspace_already_connected:
      "This Linear workspace is already connected to another Collabute workspace. Disconnect it there, then try again.",
    access_denied: "Linear authorization was cancelled.",
    oauth_failed: "Linear could not be connected. Please try again.",
  },
  slack: {
    workspace_already_connected:
      "This Slack workspace is already connected to another Collabute workspace. Disconnect it there, then try again.",
    access_denied: "Slack authorization was cancelled.",
    oauth_failed: "Slack could not be connected. Please try again.",
  },
};

export function parseIntegrationOAuthCompletion(
  url: URL
): IntegrationOAuthCompletion | null {
  const integration = url.searchParams.get("integration");
  if (integration !== "linear" && integration !== "slack") return null;

  const status = url.searchParams.get("status");
  const success = status === "success" || status === "connected";
  const errorCode = url.searchParams.get("error") ?? "oauth_failed";

  return {
    provider: integration,
    success,
    error: success
      ? undefined
      : (ERROR_COPY[integration][errorCode] ??
        ERROR_COPY[integration].oauth_failed),
  };
}
