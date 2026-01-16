import { ipcMain, app, shell, BrowserWindow } from "electron";
import { IPC_CHANNELS } from "../../shared/types";
import type {
  PermissionType,
  RecordingStartOptions,
  QARequest,
  QAStreamEvent,
  ChatRequest,
  ChatStreamEvent,
  IntegrationProvider,
  NotificationSettings,
  MeetingListQuery,
  MeetingListResponse,
  MeetingDetail,
  MeetingTranscriptResponse,
  Folder,
  CreateFolderRequest,
  UpdateFolderRequest,
  FolderItem,
  FolderItemType,
  GetFolderItemsResponse,
  GoogleCalendarStatus,
  GoogleCalendarConnectResult,
} from "../../shared/types";
import type { PermissionsService } from "../services/permissions";
import type { StorageService } from "../services/storage";
import type { RecordingService } from "../services/recording";
import type { AuthService } from "../services/auth";
import type { NotificationService } from "../services/notification.service";
import { QAClient } from "../services/api/qa-client";
import { ChatClient } from "../services/api/chat-client";
import { OAuthCallbackServer } from "../services/oauth-callback-server";

export function registerIpcHandlers(
  permissionsService: PermissionsService,
  _storageService: StorageService,
  recordingService: RecordingService,
  authService: AuthService,
  notificationService: NotificationService,
): void {
  // Permission handlers
  ipcMain.handle(IPC_CHANNELS.PERMISSIONS_CHECK, async () => {
    return permissionsService.checkAll();
  });

  ipcMain.handle(
    IPC_CHANNELS.PERMISSIONS_REQUEST,
    async (_, type: PermissionType) => {
      return permissionsService.requestPermission(type);
    },
  );

  // Auth handlers
  ipcMain.handle(IPC_CHANNELS.AUTH_GET_TOKEN, () => {
    return authService.getTokens();
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_GET_USER, () => {
    return authService.getCurrentUser();
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_LOGIN_START, async () => {
    await authService.login();
    return { success: true };
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_VALIDATE_SESSION, async () => {
    return authService.validateSession();
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_REFRESH_SESSION, async () => {
    return authService.refreshSession();
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_LOGOUT, async () => {
    await authService.logout();
    return { success: true };
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_IS_AUTHENTICATED, () => {
    return authService.isAuthenticated();
  });

  // App handlers
  ipcMain.handle(IPC_CHANNELS.APP_VERSION, () => {
    return app.getVersion();
  });

  ipcMain.handle(IPC_CHANNELS.APP_QUIT, () => {
    app.quit();
  });

  // Recording handlers
  ipcMain.handle(
    IPC_CHANNELS.RECORDING_START,
    async (_, options?: RecordingStartOptions) => {
      const serverUrl =
        options?.serverUrl ??
        process.env.COLLABUTE_API_URL ??
        "http://localhost:8080";
      const tokens = authService.getTokens();
      const token = options?.token ?? tokens?.accessToken ?? "test-token";
      const enableStreaming = options?.enableStreaming ?? true;

      return recordingService.start({
        title: options?.title,
        captureConfig: options?.captureConfig,
        serverUrl,
        token,
        enableStreaming,
      });
    },
  );

  ipcMain.handle(IPC_CHANNELS.RECORDING_STOP, async () => {
    return recordingService.stop();
  });

  ipcMain.handle(IPC_CHANNELS.RECORDING_PAUSE, async () => {
    return recordingService.pause();
  });

  ipcMain.handle(IPC_CHANNELS.RECORDING_RESUME, async () => {
    return recordingService.resume();
  });

  ipcMain.handle(IPC_CHANNELS.MEETING_GET, async () => {
    return recordingService.getCurrentMeeting();
  });

  ipcMain.handle(IPC_CHANNELS.AUDIO_LIST_DEVICES, async () => {
    return recordingService.listAudioDevices();
  });

  // Meeting list & detail handlers
  ipcMain.handle(
    IPC_CHANNELS.MEETINGS_LIST,
    async (_, query?: MeetingListQuery): Promise<MeetingListResponse> => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { meetings: [], total: 0, page: 1, limit: 20, totalPages: 0 };
      }

      try {
        const params = new URLSearchParams();
        if (query?.page) params.set("page", query.page.toString());
        if (query?.limit) params.set("limit", query.limit.toString());
        if (query?.status) params.set("status", query.status);

        const response = await fetch(
          `${serverUrl}/api/meetings?${params.toString()}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          },
        );

        if (!response.ok) {
          console.error("[Meetings] Error fetching list:", response.status);
          return { meetings: [], total: 0, page: 1, limit: 20, totalPages: 0 };
        }

        return (await response.json()) as MeetingListResponse;
      } catch (error) {
        console.error("[Meetings] Error fetching list:", error);
        return { meetings: [], total: 0, page: 1, limit: 20, totalPages: 0 };
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.MEETINGS_GET_DETAIL,
    async (_, meetingId: string): Promise<MeetingDetail | null> => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return null;
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/meetings/${meetingId}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          },
        );

        if (!response.ok) {
          console.error("[Meetings] Error fetching detail:", response.status);
          return null;
        }

        return (await response.json()) as MeetingDetail;
      } catch (error) {
        console.error("[Meetings] Error fetching detail:", error);
        return null;
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.MEETINGS_GET_TRANSCRIPT,
    async (_, meetingId: string): Promise<MeetingTranscriptResponse | null> => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return null;
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/meetings/${meetingId}/transcript`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          },
        );

        if (!response.ok) {
          console.error(
            "[Meetings] Error fetching transcript:",
            response.status,
          );
          return null;
        }

        return (await response.json()) as MeetingTranscriptResponse;
      } catch (error) {
        console.error("[Meetings] Error fetching transcript:", error);
        return null;
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.MEETINGS_REGENERATE_SUMMARY,
    async (
      _,
      meetingId: string,
    ): Promise<{ success: boolean; summary: string } | null> => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return null;
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/meetings/${meetingId}/regenerate-summary`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          },
        );

        if (!response.ok) {
          console.error(
            "[Meetings] Error regenerating summary:",
            response.status,
          );
          return { success: false, summary: "" };
        }

        return (await response.json()) as { success: boolean; summary: string };
      } catch (error) {
        console.error("[Meetings] Error regenerating summary:", error);
        return { success: false, summary: "" };
      }
    },
  );

  // Q&A handlers
  ipcMain.handle(IPC_CHANNELS.QA_STATUS, async (_, meetingId: string) => {
    const serverUrl = process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      return {
        available: false,
        rateLimitRemaining: 0,
        transcriptAvailable: false,
      };
    }

    const qaClient = new QAClient({
      baseUrl: serverUrl,
      token: tokens.accessToken,
    });

    try {
      return await qaClient.getStatus(meetingId);
    } catch (error) {
      console.error("[QA] Error getting status:", error);
      throw error;
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.QA_ASK,
    async (event, meetingId: string, request: QARequest) => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      const qaClient = new QAClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });
      const sender = event.sender;

      try {
        await qaClient.askQuestion(
          meetingId,
          request,
          (streamEvent: QAStreamEvent) => {
            sender.send(IPC_CHANNELS.QA_STREAM, streamEvent);
          },
        );
        return { success: true };
      } catch (error) {
        console.error("[QA] Error:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    },
  );

  // General Chat handler (context-aware AI chat)
  ipcMain.handle(
    IPC_CHANNELS.CHAT_SEND,
    async (event, request: ChatRequest) => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      const chatClient = new ChatClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });
      const sender = event.sender;

      try {
        await chatClient.sendMessage(
          request,
          (streamEvent: ChatStreamEvent) => {
            sender.send(IPC_CHANNELS.CHAT_STREAM, streamEvent);
          },
        );
        return { success: true };
      } catch (error) {
        console.error("[Chat] Error:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    },
  );

  // Integration handlers (deprecated - use Pipes widget)
  ipcMain.handle(
    IPC_CHANNELS.INTEGRATION_CONNECT,
    async (_, provider: IntegrationProvider) => {
      if (provider === "google-calendar") {
        return {
          success: false,
          error:
            "Google Calendar integration is now managed via Settings > Integrations",
        };
      }
      return { success: false, error: `Unknown provider: ${provider}` };
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.INTEGRATION_DISCONNECT,
    async (_, provider: IntegrationProvider) => {
      if (provider === "google-calendar") {
        return {
          success: false,
          error:
            "Google Calendar integration is now managed via Settings > Integrations",
        };
      }
      return { success: false, error: `Unknown provider: ${provider}` };
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.INTEGRATION_STATUS,
    async (_, provider: IntegrationProvider) => {
      if (provider === "google-calendar") {
        return {
          connected: false,
          email: null,
          scopes: [],
          lastSyncedAt: null,
          error: null,
        };
      }
      return {
        connected: false,
        email: null,
        scopes: [],
        lastSyncedAt: null,
        error: `Unknown provider: ${provider}`,
      };
    },
  );

  // Calendar event handlers
  ipcMain.handle(
    IPC_CHANNELS.CALENDAR_EVENTS,
    async (_, hoursAhead?: number) => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/calendar/events?hoursAhead=${hoursAhead ?? 24}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          },
        );

        if (!response.ok) {
          return [];
        }

        const data = (await response.json()) as { events: unknown[] };
        return data.events ?? [];
      } catch (error) {
        console.error("[Calendar] Error fetching events:", error);
        return [];
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.CALENDAR_DISMISS_EVENT,
    async (_, eventId: string) => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/calendar/events/${eventId}/dismiss`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          },
        );
        return { success: response.ok };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown error";
        console.error("[Calendar] Error dismissing event:", message);
        return { success: false, error: message };
      }
    },
  );

  // Notification handlers
  ipcMain.handle(IPC_CHANNELS.NOTIFICATION_SETTINGS_GET, async () => {
    return await notificationService.getSettings();
  });

  ipcMain.handle(
    IPC_CHANNELS.NOTIFICATION_SETTINGS_SET,
    async (_, settings: Partial<NotificationSettings>) => {
      return await notificationService.setSettings(settings);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.NOTIFICATION_SHOW,
    async (_, title: string, body: string, options?: { silent?: boolean }) => {
      notificationService.showNotification(title, body, options);
      return { success: true };
    },
  );

  // Widget token handler
  ipcMain.handle(IPC_CHANNELS.WIDGET_TOKEN, async () => {
    const serverUrl = process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      return {
        success: false,
        error: "Not authenticated",
        code: "NOT_AUTHENTICATED",
      };
    }

    try {
      const response = await fetch(`${serverUrl}/api/widgets/token`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        body: JSON.stringify({}),
      });

      if (!response.ok) {
        return {
          success: false,
          error: `Gateway error: ${response.status}`,
          code: "GATEWAY_ERROR",
        };
      }

      const data = (await response.json()) as {
        token?: string;
        organizationId?: string;
        error?: string;
        code?: string;
        message?: string;
      };

      if (data.error || data.code) {
        return {
          success: false,
          error: data.message ?? data.error ?? "Unknown error",
          code: data.code ?? "UNKNOWN",
        };
      }

      if (!data.token) {
        return { success: false, error: "No token received", code: "NO_TOKEN" };
      }

      return {
        success: true,
        token: data.token,
        organizationId: data.organizationId,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error("[Widget] Error fetching token:", message);
      return { success: false, error: message, code: "NETWORK_ERROR" };
    }
  });

  // Folders handlers
  ipcMain.handle(IPC_CHANNELS.FOLDERS_LIST, async (): Promise<Folder[]> => {
    const serverUrl = process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      return [];
    }

    try {
      const response = await fetch(`${serverUrl}/api/folders`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });

      if (!response.ok) {
        console.error("[Folders] Error fetching list:", response.status);
        return [];
      }

      const data = (await response.json()) as { folders: Folder[] };
      return data.folders ?? [];
    } catch (error) {
      console.error("[Folders] Error fetching list:", error);
      return [];
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.FOLDERS_CREATE,
    async (_, data: CreateFolderRequest): Promise<Folder | null> => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      try {
        const response = await fetch(`${serverUrl}/api/folders`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          body: JSON.stringify(data),
        });

        if (!response.ok) {
          const errorData = (await response.json()) as { message?: string };
          throw new Error(errorData.message ?? `Error: ${response.status}`);
        }

        return (await response.json()) as Folder;
      } catch (error) {
        console.error("[Folders] Error creating folder:", error);
        throw error;
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.FOLDERS_UPDATE,
    async (
      _,
      folderId: string,
      data: UpdateFolderRequest,
    ): Promise<Folder | null> => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      try {
        const response = await fetch(`${serverUrl}/api/folders/${folderId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          body: JSON.stringify(data),
        });

        if (!response.ok) {
          const errorData = (await response.json()) as { message?: string };
          throw new Error(errorData.message ?? `Error: ${response.status}`);
        }

        return (await response.json()) as Folder;
      } catch (error) {
        console.error("[Folders] Error updating folder:", error);
        throw error;
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.FOLDERS_DELETE,
    async (_, folderId: string): Promise<{ success: boolean }> => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      try {
        const response = await fetch(`${serverUrl}/api/folders/${folderId}`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        return { success: response.ok || response.status === 204 };
      } catch (error) {
        console.error("[Folders] Error deleting folder:", error);
        return { success: false };
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.FOLDERS_ADD_ITEMS,
    async (
      _,
      folderId: string,
      items: FolderItem[],
    ): Promise<{ added: number }> => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/folders/${folderId}/items`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify({ items }),
          },
        );

        if (!response.ok) {
          const errorData = (await response.json()) as { message?: string };
          throw new Error(errorData.message ?? `Error: ${response.status}`);
        }

        return (await response.json()) as { added: number };
      } catch (error) {
        console.error("[Folders] Error adding items:", error);
        throw error;
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.FOLDERS_REMOVE_ITEM,
    async (
      _,
      folderId: string,
      itemType: FolderItemType,
      itemId: string,
    ): Promise<{ success: boolean }> => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/folders/${folderId}/items/${itemId}?type=${itemType}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          },
        );

        return { success: response.ok || response.status === 204 };
      } catch (error) {
        console.error("[Folders] Error removing item:", error);
        return { success: false };
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.FOLDERS_GET_ITEM_FOLDERS,
    async (
      _,
      itemType: FolderItemType,
      itemId: string,
    ): Promise<string[]> => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/folders/items/${itemType}/${itemId}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          },
        );

        if (!response.ok) {
          console.error("[Folders] Error fetching item folders:", response.status);
          return [];
        }

        const data = (await response.json()) as { folderIds: string[] };
        return data.folderIds ?? [];
      } catch (error) {
        console.error("[Folders] Error fetching item folders:", error);
        return [];
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.FOLDERS_GET_ITEMS,
    async (_, folderId: string): Promise<GetFolderItemsResponse | null> => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return null;
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/folders/${folderId}/items`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          },
        );

        if (!response.ok) {
          console.error("[Folders] Error fetching folder items:", response.status);
          return null;
        }

        return (await response.json()) as GetFolderItemsResponse;
      } catch (error) {
        console.error("[Folders] Error fetching folder items:", error);
        return null;
      }
    },
  );

  // Google Calendar OAuth handlers
  ipcMain.handle(
    IPC_CHANNELS.GOOGLE_CALENDAR_CONNECT,
    async (): Promise<GoogleCalendarConnectResult> => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      const oauthServer = new OAuthCallbackServer();

      try {
        // Start local callback server
        const redirectUri = await oauthServer.start();
        console.log("[GoogleCalendar] Started callback server:", redirectUri);

        // Get OAuth URL from gateway with our local redirect
        const authUrlResponse = await fetch(
          `${serverUrl}/api/google-oauth/auth-url`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify({ redirectUri }),
          },
        );

        if (!authUrlResponse.ok) {
          oauthServer.stop();
          return { success: false, error: `Error: ${authUrlResponse.status}` };
        }

        const authUrlData = (await authUrlResponse.json()) as { url: string };

        // Open OAuth URL in system browser
        await shell.openExternal(authUrlData.url);

        // Wait for callback (with 5 minute timeout)
        const callbackResult = await oauthServer.waitForCallback(5 * 60 * 1000);
        console.log("[GoogleCalendar] Received callback with code");

        // Exchange code for tokens via gateway
        const callbackResponse = await fetch(
          `${serverUrl}/api/google-oauth/callback`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify({
              code: callbackResult.code,
              redirectUri,
            }),
          },
        );

        if (!callbackResponse.ok) {
          const errorText = await callbackResponse.text();
          console.error("[GoogleCalendar] Callback error:", errorText);
          return { success: false, error: `Failed to exchange code` };
        }

        const result = (await callbackResponse.json()) as {
          success: boolean;
          email?: string;
          error?: string;
        };

        if (result.success) {
          // Notify renderer of successful connection
          const mainWindow = BrowserWindow.getAllWindows()[0];
          if (mainWindow) {
            mainWindow.webContents.send(IPC_CHANNELS.GOOGLE_CALENDAR_CALLBACK, {
              success: true,
              email: result.email,
            });
          }

          return { success: true, email: result.email };
        }

        return { success: false, error: result.error ?? "Unknown error" };
      } catch (error) {
        oauthServer.stop();
        const message =
          error instanceof Error ? error.message : "Unknown error";
        console.error("[GoogleCalendar] Error during OAuth:", message);

        // Notify renderer of failure
        const mainWindow = BrowserWindow.getAllWindows()[0];
        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.GOOGLE_CALENDAR_CALLBACK, {
            success: false,
            error: message,
          });
        }

        return { success: false, error: message };
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.GOOGLE_CALENDAR_STATUS,
    async (): Promise<GoogleCalendarStatus> => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { connected: false };
      }

      try {
        const response = await fetch(`${serverUrl}/api/google-oauth/status`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) {
          return { connected: false };
        }

        return (await response.json()) as GoogleCalendarStatus;
      } catch (error) {
        console.error("[GoogleCalendar] Error getting status:", error);
        return { connected: false };
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.GOOGLE_CALENDAR_DISCONNECT,
    async (): Promise<{ success: boolean }> => {
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/google-oauth/disconnect`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          },
        );

        return { success: response.ok };
      } catch (error) {
        console.error("[GoogleCalendar] Error disconnecting:", error);
        return { success: false };
      }
    },
  );
}
