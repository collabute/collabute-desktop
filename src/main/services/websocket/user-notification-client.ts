import { io, Socket } from "socket.io-client";
import { EventEmitter } from "node:events";
import type {
  CalendarEventReminder,
  CalendarWatchSyncCompletedEvent,
  CalendarWatchSyncStartedEvent,
  MeetingStatusChangedEvent,
  InboxNotification,
  InboxNotificationEvent,
  SuggestionCreatedEvent,
  TaskUpdatedEvent,
  SlackSuggestionReadyPayload,
  TeamsSuggestionReadyPayload,
  MeetingShareReadyPayload,
  MeetingOverviewStartedEvent,
  MeetingOverviewDeltaEvent,
  MeetingOverviewCompletedEvent,
  MeetingOverviewFailedEvent,
  MeetingPrepReadyEvent,
} from "../../../shared/types";
import { WS_EVENTS } from "../../../shared/types";
import { parseAgentJob, type AgentJob } from "../../../shared/agent-jobs";
import {
  parseLocalAgentCommand,
  LOCAL_AGENT_SOCKET_EVENTS,
  type LocalAgentCommand,
} from "../local-agents/socket-protocol";
import {
  createBearerExtraHeaders,
  createSocketIoAuthCallback,
  isAuthConnectError,
  type SocketAuthReason,
  type SocketConnectError,
  type SocketGetToken,
} from "./socket-auth";

type UserNotificationEvents = {
  connected: [];
  disconnected: [reason: string];
  reconnecting: [attemptNumber: number];
  reconnected: [];
  error: [Error];
  calendarReminder: [CalendarEventReminder];
  calendarWatchSyncStarted: [CalendarWatchSyncStartedEvent];
  calendarWatchSyncCompleted: [CalendarWatchSyncCompletedEvent];
  meetingStatusChanged: [MeetingStatusChangedEvent];
  // New inbox events
  inboxNotification: [InboxNotification];
  agentJobUpdated: [AgentJob];
  /** Flow asked this Mac to start, steer or stop an agent run, or answered its question. */
  localAgentCommand: [LocalAgentCommand];
  suggestionCreated: [SuggestionCreatedEvent];
  taskUpdated: [TaskUpdatedEvent];
  // Slack suggestion events
  slackSuggestionReady: [SlackSuggestionReadyPayload];
  // Teams suggestion events
  teamsSuggestionReady: [TeamsSuggestionReadyPayload];
  // Post-meeting share events
  meetingShareReady: [MeetingShareReadyPayload];
  meetingOverviewStarted: [MeetingOverviewStartedEvent];
  meetingOverviewDelta: [MeetingOverviewDeltaEvent];
  meetingOverviewCompleted: [MeetingOverviewCompletedEvent];
  meetingOverviewFailed: [MeetingOverviewFailedEvent];
  meetingPrepReady: [MeetingPrepReadyEvent];
};

type TokenProvider = SocketGetToken;

interface UserNotificationConfig {
  serverUrl: string;
  token: string;
  getToken?: TokenProvider;
  userId: string;
}

/**
 * WebSocket client for user-specific notifications
 * Connects to the meeting service and subscribes to calendar reminders
 */
export class UserNotificationClient extends EventEmitter<UserNotificationEvents> {
  private socket: Socket | null = null;
  private config: UserNotificationConfig | null = null;
  private isConnected = false;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private isDestroyed = false;
  private forcedAuthRefreshAttempted = false;
  private forceRefreshNextConnect = false;
  /** The latest agents-on-this-Mac report; sent again on every (re)connect. */
  private localAgentsPresence: unknown = null;

  async connect(config: UserNotificationConfig): Promise<void> {
    if (this.isDestroyed) {
      throw new Error("UserNotificationClient has been destroyed");
    }
    if (this.socket?.connected) {
      return;
    }

    const token = await this.resolveToken(config);
    this.config = { ...config, token };

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Connection timeout"));
      }, 10000);

      // Connect to WebSocket server with /ws namespace (serverUrl is the WS base URL)
      const wsUrl = `${config.serverUrl}/ws`;

      console.log("[UserNotificationClient] Connecting to:", wsUrl);

      this.socket = io(wsUrl, {
        transports: ["websocket", "polling"],
        auth: createSocketIoAuthCallback(
          config.getToken,
          token,
          () => {
            const force = this.forceRefreshNextConnect;
            this.forceRefreshNextConnect = false;
            return force;
          },
          (freshToken) => {
            this.updateToken(freshToken);
          }
        ),
        extraHeaders: createBearerExtraHeaders(token),
        reconnection: true,
        reconnectionAttempts: this.maxReconnectAttempts,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 10000,
      });

      this.socket.on("connect", () => {
        clearTimeout(timeout);
        this.isConnected = true;
        this.reconnectAttempts = 0;
        this.forcedAuthRefreshAttempted = false;
        this.subscribeToUser();
        this.emit("connected");
        console.log("[UserNotificationClient] Connected");
        resolve();
      });

      this.socket.on("disconnect", (reason) => {
        this.isConnected = false;
        this.emit("disconnected", reason);
        console.log("[UserNotificationClient] Disconnected:", reason);

        if (reason === "io server disconnect") {
          this.socket?.connect();
        }
      });

      this.socket.on(
        "connect_error",
        async (error: SocketConnectError) => {
          clearTimeout(timeout);
          this.reconnectAttempts++;

          console.error("[UserNotificationClient] Connection error:", {
            message: error.message,
            type: error.type,
            description: error.description,
            context: error.context,
            attempt: this.reconnectAttempts,
            maxAttempts: this.maxReconnectAttempts,
          });

          // Only rotate the refresh token when the server actually rejected
          // our credentials; transport errors just retry with a fresh-enough
          // access token.
          const authRejected = isAuthConnectError(error);
          this.forceRefreshNextConnect = authRejected;
          await this.refreshSocketAuth("connect_error", {
            forceRefresh: authRejected && !this.forcedAuthRefreshAttempted,
          });

          if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            const errorMsg = `Connection failed after ${this.maxReconnectAttempts} attempts: ${error.message}`;
            console.error("[UserNotificationClient]", errorMsg);
            this.emit("error", new Error(errorMsg));
            // Cleanup on max reconnect attempts reached
            this.cleanup();
            reject(error);
          }
        }
      );

      this.socket.io.on("reconnect_attempt", (attemptNumber) => {
        void this.refreshSocketAuth("reconnect_attempt");
        this.emit("reconnecting", attemptNumber);
        console.log(
          "[UserNotificationClient] Reconnecting, attempt:",
          attemptNumber
        );
      });

      this.socket.io.on("reconnect", (attemptNumber) => {
        this.isConnected = true;
        this.emit("reconnected");
        console.log(
          "[UserNotificationClient] Reconnected after",
          attemptNumber,
          "attempts"
        );
        this.subscribeToUser();
      });

      this.setupEventHandlers();
    });
  }

  private async resolveToken(config: UserNotificationConfig): Promise<string> {
    const token =
      (await config.getToken?.({ reason: "connect" })) ?? config.token;
    if (!token) {
      throw new Error("No auth token available for notification socket");
    }
    return token;
  }

  private async refreshSocketAuth(
    reason: SocketAuthReason,
    options: { forceRefresh?: boolean } = {}
  ): Promise<void> {
    if (!this.config?.getToken || !this.socket) return;

    try {
      if (options.forceRefresh) {
        this.forcedAuthRefreshAttempted = true;
      }

      const token = await this.config.getToken({
        reason,
        forceRefresh: options.forceRefresh,
      });
      if (!token) return;

      if (!options.forceRefresh && token === this.config.token) return;

      this.updateToken(token);
      this.reconnectAttempts = 0;
      console.log("[UserNotificationClient] Refreshed socket auth for", reason);
    } catch (error) {
      console.warn("[UserNotificationClient] Failed to refresh socket auth:", error);
    }
  }

  updateToken(token: string): void {
    if (!this.config || !token) return;

    this.config = { ...this.config, token };
    this.forcedAuthRefreshAttempted = false;
    if (!this.socket) return;

    this.socket.auth = { token };
    const managerOptions = this.socket.io.opts as typeof this.socket.io.opts & {
      extraHeaders?: Record<string, string>;
    };
    managerOptions.extraHeaders = {
      ...(managerOptions.extraHeaders ?? {}),
      Authorization: `Bearer ${token}`,
    };
  }

  private setupEventHandlers(): void {
    if (!this.socket) return;

    // Handle calendar event reminders
    this.socket.on(
      WS_EVENTS.SERVER.CALENDAR_EVENT_REMINDER,
      (reminder: CalendarEventReminder) => {
        console.log("[UserNotificationClient] Received calendar reminder:", {
          eventId: reminder.eventId,
          title: reminder.title,
          minutesUntil: reminder.minutesUntil,
          reminderType: reminder.reminderType,
        });
        this.emit("calendarReminder", reminder);
      }
    );

    this.socket.on(
      WS_EVENTS.SERVER.CALENDAR_WATCH_SYNC_STARTED,
      (event: CalendarWatchSyncStartedEvent) => {
        console.log("[UserNotificationClient] Calendar watch sync started:", {
          reason: event.reason,
          startedAt: event.startedAt,
        });
        this.emit("calendarWatchSyncStarted", event);
      }
    );

    this.socket.on(
      WS_EVENTS.SERVER.CALENDAR_WATCH_SYNC_COMPLETED,
      (event: CalendarWatchSyncCompletedEvent) => {
        console.log("[UserNotificationClient] Calendar watch sync completed:", {
          reason: event.reason,
          created: event.created,
          updated: event.updated,
          deleted: event.deleted,
        });
        this.emit("calendarWatchSyncCompleted", event);
      }
    );

    // Handle meeting status changes (e.g., PROCESSING -> TRANSCRIPT_READY -> COMPLETED)
    this.socket.on(
      WS_EVENTS.SERVER.MEETING_STATUS_CHANGED,
      (event: MeetingStatusChangedEvent) => {
        console.log("[UserNotificationClient] Meeting status changed:", {
          meetingId: event.meetingId,
          title: event.title,
          previousStatus: event.previousStatus,
          newStatus: event.newStatus,
        });
        this.emit("meetingStatusChanged", event);
      }
    );

    // Handle inbox notifications (AI-generated content)
    this.socket.on(
      WS_EVENTS.SERVER.INBOX_NOTIFICATION,
      (event: InboxNotificationEvent | InboxNotification) => {
        const notification = readInboxNotificationEvent(event);
        if (!notification) {
          console.warn(
            "[UserNotificationClient] Inbox notification event missing notification payload:",
            event
          );
          return;
        }
        console.log("[UserNotificationClient] Inbox notification:", {
          id: notification.id,
          type: notification.type,
          title: notification.title,
        });
        this.emit("inboxNotification", notification);
      }
    );

    // A background agent job changed: status, step, question or result.
    this.socket.on(WS_EVENTS.SERVER.AGENT_JOB_UPDATED, (payload: unknown) => {
      const job = parseAgentJob(payload);
      if (job) this.emit("agentJobUpdated", job);
    });

    // Flow's runs on this Mac: start, steer, stop, and answers from other screens.
    for (const event of Object.values(LOCAL_AGENT_SOCKET_EVENTS.SERVER)) {
      this.socket.on(event, (payload: unknown) => {
        const command = parseLocalAgentCommand(event, payload);
        if (command) this.emit("localAgentCommand", command);
      });
    }

    // Handle suggestion created events
    this.socket.on(
      WS_EVENTS.SERVER.SUGGESTION_CREATED,
      (event: SuggestionCreatedEvent) => {
        console.log("[UserNotificationClient] Suggestions created:", {
          meetingId: event.meetingId,
          count: event.suggestionCount,
        });
        this.emit("suggestionCreated", event);
      }
    );

    // Handle task updated events
    this.socket.on(WS_EVENTS.SERVER.TASK_UPDATED, (event: TaskUpdatedEvent) => {
      this.emit("taskUpdated", event);
    });

    // Handle Slack suggestion ready events (from communication-service via meeting-service)
    this.socket.on(
      WS_EVENTS.SERVER.SLACK_SUGGESTION_READY,
      (event: SlackSuggestionReadyPayload) => {
        console.log("[UserNotificationClient] Slack suggestion ready:", {
          suggestionId: event.id,
          contextType: event.contextType,
          preview: event.preview,
        });
        this.emit("slackSuggestionReady", event);
      }
    );

    // Handle Teams suggestion ready events (from communication-service via meeting-service)
    this.socket.on(
      WS_EVENTS.SERVER.TEAMS_SUGGESTION_READY,
      (event: TeamsSuggestionReadyPayload) => {
        console.log("[UserNotificationClient] Teams suggestion ready:", {
          suggestionId: event.id,
          contextType: event.contextType,
          preview: event.preview,
        });
        this.emit("teamsSuggestionReady", event);
      }
    );

    // Handle post-meeting share ready events
    this.socket.on(
      WS_EVENTS.SERVER.MEETING_SHARE_READY,
      (event: MeetingShareReadyPayload) => {
        console.log("[UserNotificationClient] Meeting share ready:", {
          meetingId: event.meetingId,
          title: event.title,
          decisions: event.decisions.length,
          actionItems: event.actionItems.length,
        });
        this.emit("meetingShareReady", event);
      }
    );

    this.socket.on(
      WS_EVENTS.SERVER.MEETING_OVERVIEW_STARTED,
      (event: MeetingOverviewStartedEvent) => {
        this.emit("meetingOverviewStarted", event);
      }
    );

    this.socket.on(
      WS_EVENTS.SERVER.MEETING_OVERVIEW_DELTA,
      (event: MeetingOverviewDeltaEvent) => {
        this.emit("meetingOverviewDelta", event);
      }
    );

    this.socket.on(
      WS_EVENTS.SERVER.MEETING_OVERVIEW_COMPLETED,
      (event: MeetingOverviewCompletedEvent) => {
        console.log("[UserNotificationClient] Meeting overview completed:", {
          meetingId: event.meetingId,
          title: event.title,
          length: event.brief.length,
        });
        this.emit("meetingOverviewCompleted", event);
      }
    );

    this.socket.on(
      WS_EVENTS.SERVER.MEETING_OVERVIEW_FAILED,
      (event: MeetingOverviewFailedEvent) => {
        console.warn("[UserNotificationClient] Meeting overview failed:", {
          meetingId: event.meetingId,
          message: event.message,
        });
        this.emit("meetingOverviewFailed", event);
      }
    );

    this.socket.on(
      WS_EVENTS.SERVER.MEETING_PREP_READY,
      (event: MeetingPrepReadyEvent) => {
        this.emit("meetingPrepReady", event);
      }
    );

    // Handle errors
    this.socket.on(WS_EVENTS.SERVER.ERROR, (error: { message: string }) => {
      this.emit("error", new Error(error.message));
    });
  }

  private subscribeToUser(): void {
    if (!this.socket || !this.config) return;

    // User/org rooms are joined server-side after gateway auth; no client emit needed.
    console.log(
      "[UserNotificationClient] Listening for user:",
      this.config.userId
    );
    this.sendLocalAgentsPresence();
  }

  /** Tells Flow which coding agents and projects this Mac has (now and on reconnect). */
  reportLocalAgents(presence: unknown): void {
    this.localAgentsPresence = presence;
    this.sendLocalAgentsPresence();
  }

  private sendLocalAgentsPresence(): void {
    if (!this.socket?.connected || this.localAgentsPresence === null) return;
    this.socket.emit(
      LOCAL_AGENT_SOCKET_EVENTS.CLIENT.PRESENCE,
      this.localAgentsPresence
    );
  }

  async disconnect(): Promise<void> {
    if (this.isDestroyed || !this.socket) return;

    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        this.forceDisconnect();
        resolve();
      }, 2000);

      this.socket?.once("disconnect", () => {
        clearTimeout(timeout);
        this.cleanup();
        resolve();
      });

      this.socket?.disconnect();
    });
  }

  private forceDisconnect(): void {
    this.socket?.disconnect();
    this.cleanup();
  }

  private cleanup(): void {
    if (this.isDestroyed) return;
    this.socket?.removeAllListeners();
    this.socket = null;
    this.config = null;
    this.isConnected = false;
    this.reconnectAttempts = 0;
    this.forcedAuthRefreshAttempted = false;
  }

  getIsConnected(): boolean {
    return this.isConnected && !this.isDestroyed;
  }

  destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    this.forceDisconnect();
    this.removeAllListeners();
  }
}

/**
 * The meeting service sends the notification itself, not wrapped in
 * `{ notification }` as this client used to expect, so every live inbox push
 * was dropped. Accept both shapes.
 */
export function readInboxNotificationEvent(
  event: InboxNotificationEvent | InboxNotification | null | undefined
): InboxNotification | null {
  if (!event || typeof event !== "object") return null;
  if ("notification" in event && event.notification) return event.notification;
  const flat = event as InboxNotification;
  return typeof flat.id === "string" && typeof flat.title === "string" ? flat : null;
}
