import { ipcMain, app } from "electron";
import { IPC_CHANNELS } from "../../shared/types";
import type {
  PermissionType,
  RecordingStartOptions,
  QARequest,
  QAStreamEvent,
} from "../../shared/types";
import type { PermissionsService } from "../services/permissions";
import type { StorageService } from "../services/storage";
import type { RecordingService } from "../services/recording";
import type { AuthService } from "../services/auth";
import { QAClient } from "../services/api/qa-client";

export function registerIpcHandlers(
  permissionsService: PermissionsService,
  _storageService: StorageService,
  recordingService: RecordingService,
  authService: AuthService,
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

  // Recording handlers - updated to use new flow
  ipcMain.handle(
    IPC_CHANNELS.RECORDING_START,
    async (_, options?: RecordingStartOptions) => {
      // All API calls go through the gateway on port 8080
      const serverUrl =
        options?.serverUrl ??
        process.env.COLLABUTE_API_URL ??
        "http://localhost:8080";
      const tokens = authService.getTokens();
      // TODO: Re-enable auth check after testing - using test token for now
      const token = options?.token ?? tokens?.accessToken ?? "test-token";
      const enableStreaming = options?.enableStreaming ?? true; // Always enable for testing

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

  // Meeting handlers
  ipcMain.handle(IPC_CHANNELS.MEETING_GET, async () => {
    return recordingService.getCurrentMeeting();
  });

  // Audio device handlers
  ipcMain.handle(IPC_CHANNELS.AUDIO_LIST_DEVICES, async () => {
    return recordingService.listAudioDevices();
  });

  // Q&A handlers - All API calls go through the gateway
  ipcMain.handle(IPC_CHANNELS.QA_STATUS, async (_, meetingId: string) => {
    console.log("[IPC:QA_STATUS] Getting QA status for meeting:", meetingId);
    const serverUrl = process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      console.warn("[IPC:QA_STATUS] No access token available");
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
      const status = await qaClient.getStatus(meetingId);
      console.log("[IPC:QA_STATUS] Status result:", status);
      return status;
    } catch (error) {
      console.error("[IPC:QA_STATUS] Error getting status:", error);
      throw error;
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.QA_ASK,
    async (event, meetingId: string, request: QARequest) => {
      console.log("[IPC:QA_ASK] Received question request:", {
        meetingId,
        meetingIdType: typeof meetingId,
        question: request.question?.substring(0, 50),
      });
      
      const serverUrl =
        process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
      const tokens = authService.getTokens();

      console.log("[IPC:QA_ASK] Server URL:", serverUrl);
      console.log("[IPC:QA_ASK] Has access token:", !!tokens?.accessToken);

      if (!tokens?.accessToken) {
        console.error("[IPC:QA_ASK] No access token - returning auth error");
        return { success: false, error: "Not authenticated" };
      }

      const qaClient = new QAClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });
      const sender = event.sender;

      try {
        console.log("[IPC:QA_ASK] Calling qaClient.askQuestion...");
        await qaClient.askQuestion(
          meetingId,
          request,
          (streamEvent: QAStreamEvent) => {
            console.log("[IPC:QA_ASK] Stream event received:", streamEvent.type);
            // Stream events back to renderer
            sender.send(IPC_CHANNELS.QA_STREAM, streamEvent);
          },
        );

        console.log("[IPC:QA_ASK] Question request completed successfully");
        return { success: true };
      } catch (error) {
        console.error("[IPC:QA_ASK] Error during question request:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    },
  );
}
