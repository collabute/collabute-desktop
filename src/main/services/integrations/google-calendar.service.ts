import { EventEmitter } from "events";
import { shell } from "electron";
import type { StorageService } from "../storage";
import type {
  IntegrationProvider,
  IntegrationStatus,
  CalendarEvent,
} from "../../../shared/types";

export interface GoogleCalendarConfig {
  gatewayUrl: string;
}

/**
 * Google Calendar integration service
 *
 * Supports two connection methods:
 * 1. Automatic: When users log in with Google via WorkOS, tokens are captured automatically
 * 2. Manual: For users who logged in with email/password, use direct OAuth flow
 */
export class GoogleCalendarService extends EventEmitter {
  private config: GoogleCalendarConfig;
  private storage: StorageService;

  constructor(storage: StorageService, config: GoogleCalendarConfig) {
    super();
    this.storage = storage;
    this.config = config;
  }

  get provider(): IntegrationProvider {
    return "google-calendar";
  }

  /**
   * Initiates Google Calendar connection via direct OAuth flow
   *
   * Flow:
   * 1. Request one-time integration code from gateway
   * 2. Open browser with code to start OAuth
   * 3. User authorizes in browser
   * 4. Gateway redirects back to desktop app via deep link
   */
  async connect(): Promise<void> {
    const tokens = this.storage.getTokens();
    if (!tokens?.accessToken) {
      throw new Error("Not authenticated");
    }

    // Step 1: Get integration code
    const codeResponse = await fetch(
      `${this.config.gatewayUrl}/api/auth/integration-code`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        body: JSON.stringify({ provider: this.provider }),
      },
    );

    if (!codeResponse.ok) {
      const error = await codeResponse.text();
      throw new Error(`Failed to get integration code: ${error}`);
    }

    const { connectUrl } = (await codeResponse.json()) as {
      code: string;
      connectUrl: string;
      expiresIn: number;
    };

    // Step 2: Open browser to start OAuth flow
    console.log(`[GoogleCalendar] Opening OAuth URL: ${connectUrl}`);
    await shell.openExternal(connectUrl);
  }

  /**
   * Gets the current connection status from gateway
   */
  async getStatus(): Promise<IntegrationStatus> {
    const tokens = this.storage.getTokens();
    if (!tokens?.accessToken) {
      return {
        connected: false,
        email: null,
        scopes: [],
        lastSyncedAt: null,
        error: null,
      };
    }

    try {
      const response = await fetch(
        `${this.config.gatewayUrl}/api/integrations/${this.provider}/status`,
        {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        },
      );

      if (!response.ok) {
        throw new Error(`Failed to get status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      return {
        connected: false,
        email: null,
        scopes: [],
        lastSyncedAt: null,
        error: message,
      };
    }
  }

  /**
   * Disconnects Google Calendar integration
   */
  async disconnect(): Promise<boolean> {
    const tokens = this.storage.getTokens();
    if (!tokens?.accessToken) {
      return false;
    }

    try {
      const response = await fetch(
        `${this.config.gatewayUrl}/api/integrations/${this.provider}/disconnect`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        },
      );

      if (response.ok) {
        this.emit("disconnected");
        return true;
      }

      return false;
    } catch (error) {
      console.error(`Failed to disconnect ${this.provider}:`, error);
      return false;
    }
  }

  /**
   * Handles OAuth callback from deep link
   * Only handles error callbacks since success is handled during login
   */
  handleCallback(url: string): {
    success: boolean;
    email?: string;
    error?: string;
  } {
    const parsedUrl = new URL(url);
    const path = parsedUrl.pathname;

    if (path.includes("success")) {
      const email = parsedUrl.searchParams.get("email");
      this.emit("connected", { email });
      return { success: true, email: email ?? undefined };
    }

    if (path.includes("error")) {
      const message =
        parsedUrl.searchParams.get("message") ?? "Connection failed";
      console.error(`[${this.provider}] OAuth error:`, message);
      return { success: false, error: message };
    }

    return { success: false, error: "Unknown callback" };
  }

  /**
   * Gets upcoming calendar events
   */
  async getUpcomingEvents(hoursAhead: number = 24): Promise<CalendarEvent[]> {
    const tokens = this.storage.getTokens();
    if (!tokens?.accessToken) {
      return [];
    }

    try {
      const response = await fetch(
        `${this.config.gatewayUrl}/api/calendar/events?hoursAhead=${hoursAhead}`,
        {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        },
      );

      if (!response.ok) {
        return [];
      }

      const data = await response.json();
      return data.events ?? [];
    } catch (error) {
      console.error("Failed to get upcoming events:", error);
      return [];
    }
  }

  /**
   * Dismisses a calendar event reminder
   */
  async dismissEvent(eventId: string): Promise<boolean> {
    const tokens = this.storage.getTokens();
    if (!tokens?.accessToken) {
      return false;
    }

    try {
      const response = await fetch(
        `${this.config.gatewayUrl}/api/calendar/events/${eventId}/dismiss`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        },
      );

      return response.ok;
    } catch (error) {
      console.error("Failed to dismiss event:", error);
      return false;
    }
  }
}
