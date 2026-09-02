export type SocketAuthReason = "connect" | "connect_error" | "reconnect_attempt";

export type SocketGetToken = (context: {
  reason: SocketAuthReason;
  forceRefresh?: boolean;
}) => Promise<string | null | undefined>;

export type SocketConnectError = Error & {
  type?: string;
  description?: string | number | { status?: number; statusCode?: number };
  context?: unknown;
};

const AUTH_ERROR_PATTERN =
  /unauthori[sz]ed|forbidden|not authenticated|invalid token|token expired|jwt|expired/i;

/**
 * Whether a Socket.IO connect_error indicates the server rejected our
 * credentials. Transport failures ("websocket error", "timeout", "xhr poll
 * error") are not auth failures — a forced refresh there rotates the
 * single-use WorkOS refresh token for nothing and widens the window in which
 * a lost response leaves a spent token on disk.
 */
export function isAuthConnectError(error: SocketConnectError): boolean {
  if (error.type === "TransportError") return false;
  const statusFromDescription =
    typeof error.description === "number"
      ? error.description
      : typeof error.description === "object" && error.description !== null
        ? (error.description.status ?? error.description.statusCode)
        : undefined;
  const context = error.context as
    | { status?: number; statusCode?: number; responseText?: string }
    | undefined;
  const status =
    statusFromDescription ?? context?.status ?? context?.statusCode;
  if (status === 401 || status === 403) return true;
  return AUTH_ERROR_PATTERN.test(
    `${error.message ?? ""} ${typeof error.description === "string" ? error.description : ""} ${context?.responseText ?? ""}`
  );
}

export function createBearerExtraHeaders(
  token: string
): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

/**
 * Socket.IO auth callback so each connection/reconnect uses a fresh access token.
 */
export function createSocketIoAuthCallback(
  getToken: SocketGetToken | undefined,
  fallbackToken: string,
  shouldForceRefresh: () => boolean,
  onTokenResolved?: (token: string) => void
): (callback: (data: { token: string }) => void) => void {
  return (callback) => {
    void (async () => {
      const forceRefresh = shouldForceRefresh();
      try {
        const token =
          (await getToken?.({
            reason: forceRefresh ? "connect_error" : "connect",
            forceRefresh,
          })) ?? fallbackToken;
        onTokenResolved?.(token);
        callback({ token });
      } catch {
        onTokenResolved?.(fallbackToken);
        callback({ token: fallbackToken });
      }
    })();
  };
}
