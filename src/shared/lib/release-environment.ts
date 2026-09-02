export type AppReleaseEnvironment = "local" | "dev" | "uat" | "production";

export interface AppEnvironmentInfo {
  environment: AppReleaseEnvironment;
  label: "LOCAL" | "DEV" | "UAT" | "PRODUCTION";
  productName: string;
  apiOrigin: string;
  isConfigurationConsistent: boolean;
}

export function shouldShowAppEnvironmentBadge({
  environment,
  isConfigurationConsistent,
}: AppEnvironmentInfo): boolean {
  return environment !== "production" || !isConfigurationConsistent;
}

interface ResolveAppEnvironmentInfoInput {
  releaseEnvironment: string | undefined;
  productName: string;
  apiUrl: string;
}

const RELEASE_LABELS: Record<
  AppReleaseEnvironment,
  AppEnvironmentInfo["label"]
> = {
  local: "LOCAL",
  dev: "DEV",
  uat: "UAT",
  production: "PRODUCTION",
};

function normalizeEnvironment(
  value: string | undefined
): AppReleaseEnvironment {
  const normalized = value?.trim().toLowerCase();
  if (
    normalized === "local" ||
    normalized === "dev" ||
    normalized === "uat" ||
    normalized === "production"
  ) {
    return normalized;
  }
  return "production";
}

function getApiOrigin(apiUrl: string): string {
  try {
    return new URL(apiUrl).origin;
  } catch {
    return apiUrl.trim();
  }
}

function apiMatchesEnvironment(
  environment: AppReleaseEnvironment,
  apiOrigin: string
): boolean {
  const hostname = (() => {
    try {
      return new URL(apiOrigin).hostname.toLowerCase();
    } catch {
      return "";
    }
  })();

  switch (environment) {
    case "local":
      return hostname === "localhost" || hostname === "127.0.0.1";
    case "dev":
      return hostname.includes("collabute-gateway-dev");
    case "uat":
      return hostname.includes("collabute-gateway-uat");
    case "production":
      return hostname === "api.collabute.ai";
  }
}

/**
 * Suffix appended to the Electron `userData` directory so that builds pointed
 * at different backends keep separate token vaults. Returns null for the
 * packaged production app so existing installs keep their current data.
 */
export function resolveUserDataSuffix({
  isPackaged,
  releaseEnvironment,
  apiUrl,
}: {
  isPackaged: boolean;
  releaseEnvironment: string | undefined;
  apiUrl: string | undefined;
}): string | null {
  const environment = normalizeEnvironment(releaseEnvironment);
  if (isPackaged && environment === "production") {
    return null;
  }
  const hostname = (() => {
    if (!apiUrl) return "localhost";
    try {
      return new URL(apiUrl).hostname.toLowerCase();
    } catch {
      return apiUrl.trim().toLowerCase();
    }
  })();
  const host = hostname.replace(/[^a-z0-9.-]+/g, "-") || "localhost";
  return isPackaged ? `${environment}-${host}` : `local-${host}`;
}

export function resolveAppEnvironmentInfo({
  releaseEnvironment,
  productName,
  apiUrl,
}: ResolveAppEnvironmentInfoInput): AppEnvironmentInfo {
  const environment = normalizeEnvironment(releaseEnvironment);
  const apiOrigin = getApiOrigin(apiUrl);

  return {
    environment,
    label: RELEASE_LABELS[environment],
    productName,
    apiOrigin,
    isConfigurationConsistent: apiMatchesEnvironment(environment, apiOrigin),
  };
}
