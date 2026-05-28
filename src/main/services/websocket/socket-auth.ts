export type SocketAuthReason = "connect" | "connect_error" | "reconnect_attempt";

export type SocketGetToken = (context: {
  reason: SocketAuthReason;
  forceRefresh?: boolean;
}) => Promise<string | null | undefined>;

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
