import type { AuthService } from "../services/auth";

/**
 * Authenticated fetch for gateway API calls from the main process.
 *
 * Uses getFreshAccessToken() so tokens within 2 minutes of expiry refresh
 * proactively instead of costing a 401 round trip; a 401 anyway triggers a
 * forced refresh and a single retry. Throws "Not authenticated" when no
 * token can be produced — callers should let that propagate so the renderer
 * sees an error instead of caching empty data as success.
 */
export type ApiFetch = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Picks the fetch for one call. `pooled` (Electron's net.fetch) keeps the
 * connection to the API open between calls; Node's fetch in the main
 * process reconnected every time (~0.5s of TCP and TLS per call). Bodies
 * other than plain strings (streams, forms) stay on Node's fetch, which
 * every existing caller was written against.
 */
export function chooseApiFetch(pooled: ApiFetch | null, init?: RequestInit): ApiFetch {
  const plainBody = init?.body === undefined || init?.body === null || typeof init.body === "string";
  return pooled && plainBody ? pooled : (input, options) => fetch(input, options);
}

export function createFetchWithAuthRetry(
  authService: AuthService,
  pooledFetch: ApiFetch | null = null
) {
  return async (input: string, init?: RequestInit): Promise<Response> => {
    const execute = async (forceRefresh: boolean): Promise<Response> => {
      const token = await authService.getFreshAccessToken(
        forceRefresh ? { forceRefresh: true } : {}
      );
      if (!token) {
        throw new Error("Not authenticated");
      }

      const headers = new Headers(init?.headers);
      headers.set("Authorization", `Bearer ${token}`);

      return chooseApiFetch(pooledFetch, init)(input, {
        ...init,
        headers,
      });
    };

    const firstResponse = await execute(false);
    if (firstResponse.status !== 401) {
      return firstResponse;
    }

    return execute(true);
  };
}

export type FetchWithAuthRetry = ReturnType<typeof createFetchWithAuthRetry>;
