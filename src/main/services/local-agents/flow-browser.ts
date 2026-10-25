import type {
  BrowserCallRequest,
  BrowserCallResponse,
  FlowBrowser,
} from "./types";

const PATH = "/api/chat/browser-call";

export type FlowBrowserDeps = {
  /** Electron's net.fetch in the app; any fetch in tests. */
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  apiUrl(): string;
  accessToken(): Promise<string | null>;
};

/**
 * The user's Chrome for local agents, through the meeting-service
 * (POST /api/chat/browser-call → Flow in Chrome). The server streams spaces
 * while a call waits (sign-in hand-offs can take minutes), then the JSON.
 */
export function createFlowBrowser(deps: FlowBrowserDeps): FlowBrowser {
  return {
    async call(
      request: BrowserCallRequest,
      signal?: AbortSignal
    ): Promise<BrowserCallResponse> {
      const token = await deps.accessToken();
      if (!token) {
        return {
          ok: false,
          error: {
            code: "NOT_SIGNED_IN",
            message: "Collabute is signed out on this Mac.",
          },
        };
      }
      let response: Response;
      try {
        response = await deps.fetch(
          `${deps.apiUrl().replace(/\/$/, "")}${PATH}`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify(request),
            ...(signal ? { signal } : {}),
          }
        );
      } catch (error) {
        if (signal?.aborted)
          return {
            ok: false,
            error: { code: "STOPPED_BY_USER", message: "The run was stopped." },
          };
        return {
          ok: false,
          error: {
            code: "NETWORK",
            message: `Couldn't reach Collabute: ${(error as Error).message}`,
          },
        };
      }
      const body = await response.text();
      if (!response.ok) {
        return {
          ok: false,
          error: {
            code: `HTTP_${response.status}`,
            message: body.trim().slice(0, 300) || response.statusText,
          },
        };
      }
      try {
        return JSON.parse(body) as BrowserCallResponse;
      } catch {
        return {
          ok: false,
          error: {
            code: "BAD_RESPONSE",
            message: "Collabute sent a reply Flow couldn't read.",
          },
        };
      }
    },
  };
}
