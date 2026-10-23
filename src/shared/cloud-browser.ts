/**
 * The user's cloud browser: a Chrome on a cloud VM that background jobs use,
 * signed in to the sites the user chose (mirrors meeting-service
 * src/agent-sandbox/agent-sandbox.service.ts CloudBrowserStatus).
 */
export type CloudBrowserState =
  | "none"
  | "starting"
  | "open"
  | "saving"
  | "ready"
  | "failed";

export interface CloudBrowserStatus {
  available: boolean;
  state: CloudBrowserState;
  /** Sites with saved logins, by domain. */
  sites: string[];
  savedAt: string | null;
  error: string | null;
  /** While `open`: the stream to sign in through. Main process only. */
  desktopUrl?: string;
}

/** What Settings shows while Connect sites runs, on top of the saved status. */
export type CloudBrowserConnectResult =
  | { status: "connected" }
  | { status: "cancelled" }
  | { status: "failed"; error: string };

const STATES = new Set<CloudBrowserState>([
  "none",
  "starting",
  "open",
  "saving",
  "ready",
  "failed",
]);

export function parseCloudBrowserStatus(value: unknown): CloudBrowserStatus {
  const v =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const state =
    typeof v.state === "string" && STATES.has(v.state as CloudBrowserState)
      ? (v.state as CloudBrowserState)
      : "none";
  return {
    available: v.available === true,
    state,
    sites: Array.isArray(v.sites)
      ? v.sites.filter((site): site is string => typeof site === "string")
      : [],
    savedAt: typeof v.savedAt === "string" ? v.savedAt : null,
    error: typeof v.error === "string" ? v.error : null,
    ...(typeof v.desktopUrl === "string" && /^https:\/\//.test(v.desktopUrl)
      ? { desktopUrl: v.desktopUrl }
      : {}),
  };
}

/** The status the renderer gets: never the secret stream URL. */
export function publicCloudBrowserStatus(
  status: CloudBrowserStatus
): CloudBrowserStatus {
  const { desktopUrl: _secret, ...rest } = status;
  return rest;
}
