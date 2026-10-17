import { BrowserWindow } from "electron";
import type { AuthService } from "../services/auth";
import type { IpcHandlerRegistry } from "../utils/ipc-handler-registry";
import { createFetchWithAuthRetry } from "../lib/fetch-with-auth-retry";
import {
  parseCaldavErrorBody,
  validateCaldavAccountId,
  validateCaldavCalendarChanges,
  validateCaldavConnectInput,
  validateCaldavPassword,
} from "../lib/caldav-input";
import { safeOpenExternal } from "../utils/safe-open-external";
import { createOAuthState } from "../utils/oauth-state-store";
import { deepLinkUrl } from "../../shared/deep-link";
import { IPC_CHANNELS } from "../../shared/types";
import type {
  BookingProvider,
  BookingProviderConnectResult,
  BookingProviderStatus,
  CaldavAccount,
  CaldavAccountResult,
  CaldavAccountsResult,
  CaldavDisconnectResult,
  CaldavError,
  CaldavStatus,
} from "../../shared/types";

interface CalendarProviderDeps {
  registry: IpcHandlerRegistry;
  auth: AuthService;
  baseUrl: () => string;
  isOffline: () => boolean;
  warnOffline: (label: string) => void;
}

/** Gateway route prefix and channels for each booking source. */
export const BOOKING_PROVIDER_CONFIG: Record<
  BookingProvider,
  {
    label: string;
    prefix: string;
    completeRoute: string;
    channels: {
      connect: string;
      callback: string;
      disconnect: string;
      status: string;
    };
  }
> = {
  calendly: {
    label: "Calendly",
    prefix: "/api/calendly-oauth",
    completeRoute: "integrations/calendly/complete",
    channels: {
      connect: IPC_CHANNELS.CALENDLY_CONNECT,
      callback: IPC_CHANNELS.CALENDLY_CALLBACK,
      disconnect: IPC_CHANNELS.CALENDLY_DISCONNECT,
      status: IPC_CHANNELS.CALENDLY_STATUS,
    },
  },
  calcom: {
    label: "Cal.com",
    prefix: "/api/calcom-oauth",
    completeRoute: "integrations/calcom/complete",
    channels: {
      connect: IPC_CHANNELS.CALCOM_CONNECT,
      callback: IPC_CHANNELS.CALCOM_CALLBACK,
      disconnect: IPC_CHANNELS.CALCOM_DISCONNECT,
      status: IPC_CHANNELS.CALCOM_STATUS,
    },
  },
};

const OFFLINE_ERROR: CaldavError = { code: "offline", message: "Offline" };
const UNAUTHENTICATED_ERROR: CaldavError = {
  code: "not_authenticated",
  message: "Not authenticated",
};

function errorFromThrown(error: unknown): CaldavError {
  const message = error instanceof Error ? error.message : "Unknown error";
  if (message === "Not authenticated") return UNAUTHENTICATED_ERROR;
  return { code: "unknown", message };
}

async function readCaldavError(response: Response): Promise<CaldavError> {
  const body = await response.json().catch(() => null);
  return parseCaldavErrorBody(response.status, body);
}

export function registerCalendarProviderHandlers({
  registry,
  auth,
  baseUrl,
  isOffline,
  warnOffline,
}: CalendarProviderDeps): void {
  const request = createFetchWithAuthRetry(auth);

  /**
   * Single attempt, no 401 retry: requests that carry a CalDAV password go to
   * the gateway exactly once and the body is dropped right after.
   */
  const requestOnce = async (
    path: string,
    init: RequestInit
  ): Promise<Response> => {
    const token = await auth.getFreshAccessToken();
    if (!token) throw new Error("Not authenticated");
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    return fetch(`${baseUrl()}${path}`, { ...init, headers });
  };

  const syncCalendarsInBackground = () => {
    void request(`${baseUrl()}/api/calendar/sync`, { method: "POST" }).catch(
      (error) => {
        console.warn("[CalDAV] Calendar sync after change failed:", error);
      }
    );
  };

  const accountResult = async (
    response: Response
  ): Promise<CaldavAccountResult> => {
    if (!response.ok) {
      return { success: false, error: await readCaldavError(response) };
    }
    const account = (await response.json()) as CaldavAccount;
    return { success: true, account };
  };

  // ============================================
  // CalDAV accounts
  // ============================================

  registry.registerHandler(
    IPC_CHANNELS.CALDAV_LIST_ACCOUNTS,
    async (): Promise<CaldavAccountsResult> => {
      if (isOffline()) {
        warnOffline("CALDAV_LIST_ACCOUNTS");
        return { success: false, error: OFFLINE_ERROR };
      }
      try {
        const response = await request(`${baseUrl()}/api/caldav/accounts`);
        if (!response.ok) {
          return { success: false, error: await readCaldavError(response) };
        }
        const data = (await response.json()) as { accounts?: CaldavAccount[] };
        return { success: true, accounts: data.accounts ?? [] };
      } catch (error) {
        console.error("[CalDAV] Error listing accounts:", error);
        return { success: false, error: errorFromThrown(error) };
      }
    }
  );

  registry.registerHandler(
    IPC_CHANNELS.CALDAV_CONNECT,
    async (_, rawInput: unknown): Promise<CaldavAccountResult> => {
      const input = validateCaldavConnectInput(rawInput);
      if (!input.ok) return { success: false, error: input.error };
      if (isOffline()) {
        warnOffline("CALDAV_CONNECT");
        return { success: false, error: OFFLINE_ERROR };
      }
      try {
        const response = await requestOnce("/api/caldav/accounts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input.value),
        });
        const result = await accountResult(response);
        if (result.success) syncCalendarsInBackground();
        return result;
      } catch (error) {
        // Log the failure kind only: the request body holds the password.
        console.error(
          "[CalDAV] Error connecting account:",
          error instanceof Error ? error.name : "unknown"
        );
        return { success: false, error: errorFromThrown(error) };
      }
    }
  );

  registry.registerHandler(
    IPC_CHANNELS.CALDAV_UPDATE_CALENDARS,
    async (
      _,
      rawAccountId: unknown,
      rawChanges: unknown
    ): Promise<CaldavAccountResult> => {
      const accountId = validateCaldavAccountId(rawAccountId);
      if (!accountId.ok) return { success: false, error: accountId.error };
      const changes = validateCaldavCalendarChanges(rawChanges);
      if (!changes.ok) return { success: false, error: changes.error };
      if (isOffline()) {
        warnOffline("CALDAV_UPDATE_CALENDARS");
        return { success: false, error: OFFLINE_ERROR };
      }
      try {
        const response = await request(
          `${baseUrl()}/api/caldav/accounts/${encodeURIComponent(
            accountId.value
          )}/calendars`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ calendars: changes.value }),
          }
        );
        const result = await accountResult(response);
        if (result.success) syncCalendarsInBackground();
        return result;
      } catch (error) {
        console.error("[CalDAV] Error updating calendars:", error);
        return { success: false, error: errorFromThrown(error) };
      }
    }
  );

  registry.registerHandler(
    IPC_CHANNELS.CALDAV_REAUTH,
    async (
      _,
      rawAccountId: unknown,
      rawPassword: unknown
    ): Promise<CaldavAccountResult> => {
      const accountId = validateCaldavAccountId(rawAccountId);
      if (!accountId.ok) return { success: false, error: accountId.error };
      const password = validateCaldavPassword(rawPassword);
      if (!password.ok) return { success: false, error: password.error };
      if (isOffline()) {
        warnOffline("CALDAV_REAUTH");
        return { success: false, error: OFFLINE_ERROR };
      }
      try {
        const response = await requestOnce(
          `/api/caldav/accounts/${encodeURIComponent(accountId.value)}/reauth`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password: password.value }),
          }
        );
        const result = await accountResult(response);
        if (result.success) syncCalendarsInBackground();
        return result;
      } catch (error) {
        console.error(
          "[CalDAV] Error reconnecting account:",
          error instanceof Error ? error.name : "unknown"
        );
        return { success: false, error: errorFromThrown(error) };
      }
    }
  );

  registry.registerHandler(
    IPC_CHANNELS.CALDAV_DISCONNECT,
    async (_, rawAccountId: unknown): Promise<CaldavDisconnectResult> => {
      const accountId = validateCaldavAccountId(rawAccountId);
      if (!accountId.ok) return { success: false, error: accountId.error };
      if (isOffline()) {
        warnOffline("CALDAV_DISCONNECT");
        return { success: false, error: OFFLINE_ERROR };
      }
      try {
        const response = await request(
          `${baseUrl()}/api/caldav/accounts/${encodeURIComponent(
            accountId.value
          )}`,
          { method: "DELETE" }
        );
        if (!response.ok) {
          return { success: false, error: await readCaldavError(response) };
        }
        return { success: true };
      } catch (error) {
        console.error("[CalDAV] Error disconnecting account:", error);
        return { success: false, error: errorFromThrown(error) };
      }
    }
  );

  registry.registerHandler(
    IPC_CHANNELS.CALDAV_STATUS,
    async (): Promise<CaldavStatus> => {
      const disconnected: CaldavStatus = {
        connected: false,
        accountCount: 0,
        needsReauth: false,
      };
      if (isOffline()) {
        warnOffline("CALDAV_STATUS");
        return disconnected;
      }
      try {
        const response = await request(`${baseUrl()}/api/caldav/status`);
        if (!response.ok) return disconnected;
        return normalizeCaldavStatus(await response.json());
      } catch (error) {
        console.error("[CalDAV] Error getting status:", error);
        return disconnected;
      }
    }
  );

  // ============================================
  // Calendly / Cal.com (booking sources)
  // ============================================

  for (const provider of Object.keys(
    BOOKING_PROVIDER_CONFIG
  ) as BookingProvider[]) {
    const config = BOOKING_PROVIDER_CONFIG[provider];
    const logTag = `[${config.label}]`;

    registry.registerHandler(
      config.channels.connect,
      async (): Promise<BookingProviderConnectResult> => {
        const tokens = auth.getTokens();
        if (!tokens?.accessToken) {
          return { success: false, error: "Not authenticated" };
        }
        if (isOffline()) {
          warnOffline(`${provider.toUpperCase()}_CONNECT`);
          return { success: false, error: "Offline" };
        }

        try {
          // The state nonce round-trips through the completion deep link and
          // is checked in handleBookingOAuthComplete (CSRF).
          const state = createOAuthState(provider);
          const returnUri = `${deepLinkUrl(
            config.completeRoute
          )}?state=${encodeURIComponent(state)}`;

          const response = await fetch(`${baseUrl()}${config.prefix}/auth-url`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify({ returnUri }),
          });

          if (!response.ok) {
            const error = await readCaldavError(response);
            return { success: false, error: error.message };
          }

          const data = (await response.json()) as {
            url: string;
            state?: string;
          };
          if (!(await safeOpenExternal(data.url))) {
            return { success: false, error: "Blocked unsafe OAuth URL" };
          }
          return { success: true, pending: true };
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Unknown error";
          console.error(`${logTag} Error during OAuth:`, message);
          const mainWindow = BrowserWindow.getAllWindows()[0];
          mainWindow?.webContents.send(config.channels.callback, {
            success: false,
            error: message,
          });
          return { success: false, error: message };
        }
      }
    );

    registry.registerHandler(
      config.channels.status,
      async (): Promise<BookingProviderStatus> => {
        const tokens = auth.getTokens();
        if (!tokens?.accessToken) return { connected: false };
        if (isOffline()) {
          warnOffline(`${provider.toUpperCase()}_STATUS`);
          return { connected: false };
        }
        try {
          const response = await fetch(`${baseUrl()}${config.prefix}/status`, {
            headers: { Authorization: `Bearer ${tokens.accessToken}` },
          });
          if (!response.ok) return { connected: false };
          return normalizeBookingProviderStatus(await response.json());
        } catch (error) {
          console.error(`${logTag} Error getting status:`, error);
          return { connected: false };
        }
      }
    );

    registry.registerHandler(
      config.channels.disconnect,
      async (): Promise<{ success: boolean }> => {
        const tokens = auth.getTokens();
        if (!tokens?.accessToken) return { success: false };
        if (isOffline()) {
          warnOffline(`${provider.toUpperCase()}_DISCONNECT`);
          return { success: false };
        }
        try {
          const response = await fetch(
            `${baseUrl()}${config.prefix}/disconnect`,
            {
              method: "POST",
              headers: { Authorization: `Bearer ${tokens.accessToken}` },
            }
          );
          return { success: response.ok };
        } catch (error) {
          console.error(`${logTag} Error disconnecting:`, error);
          return { success: false };
        }
      }
    );
  }
}

export function normalizeCaldavStatus(value: unknown): CaldavStatus {
  const data = (value ?? {}) as Partial<CaldavStatus>;
  return {
    connected: data.connected === true,
    accountCount:
      typeof data.accountCount === "number" && data.accountCount > 0
        ? data.accountCount
        : 0,
    needsReauth: data.needsReauth === true,
  };
}

export function normalizeBookingProviderStatus(
  value: unknown
): BookingProviderStatus {
  const data = (value ?? {}) as BookingProviderStatus;
  return {
    connected: data.connected === true,
    available: data.available !== false,
    email: typeof data.email === "string" ? data.email : undefined,
    displayName:
      typeof data.displayName === "string" ? data.displayName : undefined,
    needsReauth: data.needsReauth === true,
    webhookStatus:
      data.webhookStatus === "active" ||
      data.webhookStatus === "unavailable_plan" ||
      data.webhookStatus === "error"
        ? data.webhookStatus
        : null,
    capabilities: data.capabilities,
  };
}
