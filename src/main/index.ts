import {
  app,
  BrowserWindow,
  screen,
  shell,
  nativeImage,
  session,
  protocol,
  net,
  Menu,
} from "electron";
import { pathToFileURL } from "node:url";
import started from "electron-squirrel-startup";
import path from "node:path";
import fs from "node:fs";
import { registerIpcHandlers } from "./ipc/handlers";
import { PermissionsService } from "./services/permissions";
import { StorageService } from "./services/storage";
import { RecordingService } from "./services/recording";
import { AuthService } from "./services/auth";
import { NotificationService } from "./services/notification.service";
import { UserNotificationClient } from "./services/websocket/user-notification-client";
import { NetworkMonitor } from "./services/network-monitor";
import { TrayManager } from "./tray/tray-manager";
import { updaterService } from "./services/updater";
import { IPC_CHANNELS, type RecordingState, type UiPreferences } from "../shared/types";
import { ipcHandlerRegistry } from "./utils/ipc-handler-registry";
import { timerRegistry } from "./utils/timer-registry";
import { ipcBroadcaster } from "./utils/ipc-broadcaster";
import { mainProcessMonitor } from "./utils/performance-monitor";
import { posthogLogger } from "./services/posthog-logger";

const debugElectron =
  process.env.DEBUG_ELECTRON === "1" ||
  process.argv.includes("--debug-electron");

app.commandLine.appendSwitch("disable-gpu-sandbox");
app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("disable-software-rasterizer");
if (debugElectron) {
  app.commandLine.appendSwitch("enable-logging");
}

// Register custom protocol BEFORE app.ready so the renderer can load via a proper
// origin instead of file:// (which breaks ES module scripts in packaged Electron apps).
protocol.registerSchemesAsPrivileged([
  {
    scheme: "collabute-app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

if (started) {
  app.quit();
}

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string;
declare const MAIN_WINDOW_VITE_NAME: string;

class CollabuteApp {
  private static readonly UI_PREFERENCES_KEY = "ui_preferences";
  private static readonly DEFAULT_UI_PREFERENCES: UiPreferences = {
    recordingPillEnabled: true,
    recordingPillPosition: null,
  };

  private mainWindow: BrowserWindow | null = null;
  private recordingPillWindow: BrowserWindow | null = null;
  private trayManager: TrayManager | null = null;
  private permissionsService: PermissionsService;
  private storageService: StorageService;
  private recordingService: RecordingService;
  private authService: AuthService;
  private notificationService: NotificationService;
  private userNotificationClient: UserNotificationClient;
  private networkMonitor: NetworkMonitor;
  private uiPreferences: UiPreferences;
  private recordingPillDismissed = false;
  private previousRecordingStatus: RecordingState["status"] = "idle";
  private isQuitting = false;
  private logStream: fs.WriteStream | null = null;

  constructor() {
    this.permissionsService = new PermissionsService();
    this.storageService = new StorageService();
    this.recordingService = new RecordingService();
    this.authService = new AuthService(this.storageService);
    this.notificationService = new NotificationService(this.storageService);
    this.userNotificationClient = new UserNotificationClient();
    this.networkMonitor = new NetworkMonitor();
    this.uiPreferences = this.loadUiPreferences();

    // Global error handlers for main process
    process.on("unhandledRejection", (reason) => {
      const error =
        reason instanceof Error ? reason : new Error(String(reason));
      const message = error.message.toLowerCase();
      const isNetworkError =
        message.includes("failed to fetch") ||
        message.includes("network") ||
        message.includes("connection");

      if (isNetworkError) {
        console.warn("[Main] Suppressed network rejection:", error.message);
        return;
      }

      console.error("[Main] Unhandled promise rejection:", error);
      // Capture in PostHog for error tracking (if initialized)
      posthogLogger.captureException(error, "error", {
        component: "main",
        action: "unhandled_promise_rejection",
      });
    });

    process.on("uncaughtException", (error) => {
      console.error("[Main] Uncaught exception:", error);
      // Capture fatal error in PostHog (if initialized)
      posthogLogger.captureFatalError(error, {
        component: "main",
        action: "uncaught_exception",
      });
    });

    this.notificationService.on("notification-clicked", (data) => {
      if (data.type === "meeting-reminder" && data.meetingUrl) {
        shell.openExternal(data.meetingUrl);
      }

      // Handle transcript ready click - send to renderer for navigation
      if (data.type === "transcript-ready" && data.meetingId) {
        if (this.mainWindow) {
          this.mainWindow.webContents.send(IPC_CHANNELS.NOTIFICATION_CLICKED, {
            type: "transcript-ready",
            meetingId: data.meetingId,
          });
        }
      }
    });

    this.userNotificationClient.on("calendarReminder", (reminder) => {
      void this.notificationService.showMeetingReminder(reminder);
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.CALENDAR_EVENT_REMINDER,
          reminder
        );
      }
    });

    // Handle meeting status changes (e.g., transcript ready)
    this.userNotificationClient.on("meetingStatusChanged", (event) => {
      // Only notify when meeting transitions to COMPLETED (transcript ready)
      if (
        event.newStatus === "COMPLETED" &&
        event.previousStatus === "PROCESSING"
      ) {
        this.notificationService.showTranscriptReady(
          event.meetingId,
          event.title
        );

        // Broadcast to renderer for UI updates (include AI-generated title)
        if (this.mainWindow) {
          this.mainWindow.webContents.send(
            IPC_CHANNELS.TRANSCRIPTION_COMPLETE,
            event.meetingId,
            event.title
          );
        }
      }
    });

    // Handle Slack suggestion ready events
    this.userNotificationClient.on("slackSuggestionReady", (event) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.SLACK_SUGGESTION_READY,
          event
        );
      }
    });

    // Handle post-meeting share ready events
    this.userNotificationClient.on("meetingShareReady", (event) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.MEETING_SHARE_READY,
          event
        );
      }
    });

    // Handle inbox notifications (AI-generated content) - forward to renderer
    this.userNotificationClient.on("inboxNotification", (notification) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.INBOX_ON_NEW,
          notification
        );
      }
    });

    this.authService.on("authenticated", (data) => {
      void this.connectUserNotifications(data.user.id, data.tokens.accessToken);
      this.recordingService.prewarmAudioBridge();
      if (data.googleConnected) {
        void this.triggerInitialCalendarSync();
      }
    });

    this.authService.on("logout", () => {
      void this.userNotificationClient.disconnect();
    });

    this.networkMonitor.on("online", () => {
      const user = this.authService.getCurrentUser();
      const tokens = this.authService.getTokens();
      if (user?.id && tokens?.accessToken) {
        void this.connectUserNotifications(user.id, tokens.accessToken);
      }
    });

    this.recordingService.onStateChanged((state) => {
      const wasActive =
        this.previousRecordingStatus === "starting" ||
        this.previousRecordingStatus === "recording" ||
        this.previousRecordingStatus === "paused";
      const isActive =
        state.status === "starting" ||
        state.status === "recording" ||
        state.status === "paused";

      if (!wasActive && isActive) {
        this.recordingPillDismissed = false;
      }
      if (!isActive) {
        this.recordingPillDismissed = false;
      }
      this.previousRecordingStatus = state.status;
      this.syncRecordingPillVisibility(state);
    });
  }

  private async connectUserNotifications(
    userId: string,
    token: string
  ): Promise<void> {
    try {
      const wsUrl = this.storageService.getResolvedWsUrl();
      await this.userNotificationClient.connect({
        serverUrl: wsUrl,
        token,
        userId,
      });
    } catch (error) {
      console.error("[App] Failed to connect to notifications:", error);
    }
  }

  private async triggerInitialCalendarSync(): Promise<void> {
    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) return;

    const gatewayUrl = this.storageService.getResolvedApiUrl();
    try {
      await fetch(`${gatewayUrl}/api/calendar/sync`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });
    } catch (error) {
      console.error("[App] Calendar sync failed:", error);
    }
  }

  private loadUiPreferences(): UiPreferences {
    const raw = this.storageService.getSecure(CollabuteApp.UI_PREFERENCES_KEY);
    if (!raw) {
      return CollabuteApp.DEFAULT_UI_PREFERENCES;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<UiPreferences>;
      return {
        recordingPillEnabled:
          parsed.recordingPillEnabled ??
          CollabuteApp.DEFAULT_UI_PREFERENCES.recordingPillEnabled,
        recordingPillPosition:
          parsed.recordingPillPosition ??
          CollabuteApp.DEFAULT_UI_PREFERENCES.recordingPillPosition,
      };
    } catch {
      return CollabuteApp.DEFAULT_UI_PREFERENCES;
    }
  }

  private persistUiPreferences(): void {
    this.storageService.setSecure(
      CollabuteApp.UI_PREFERENCES_KEY,
      JSON.stringify(this.uiPreferences)
    );
  }

  private shouldShowRecordingPill(state: RecordingState): boolean {
    if (!this.uiPreferences.recordingPillEnabled) return false;
    if (this.recordingPillDismissed) return false;
    return (
      state.status === "starting" ||
      state.status === "recording" ||
      state.status === "paused"
    );
  }

  private syncRecordingPillVisibility(state = this.recordingService.getState()): void {
    if (!this.shouldShowRecordingPill(state)) {
      if (this.recordingPillWindow && !this.recordingPillWindow.isDestroyed()) {
        this.recordingPillWindow.hide();
      }
      return;
    }

    if (!this.recordingPillWindow || this.recordingPillWindow.isDestroyed()) {
      this.createRecordingPillWindow();
      return;
    }

    if (!this.recordingPillWindow.isVisible()) {
      this.recordingPillWindow.showInactive();
    }
  }

  private createRecordingPillWindow(): void {
    if (this.recordingPillWindow && !this.recordingPillWindow.isDestroyed()) {
      return;
    }

    const primaryDisplay = screen.getPrimaryDisplay();
    const workArea = primaryDisplay.workArea;
    const width = 156;
    const height = 30;

    const defaultX = Math.floor(workArea.x + workArea.width - width - 24);
    const defaultY = Math.floor(workArea.y + 28);
    const x = this.uiPreferences.recordingPillPosition?.x ?? defaultX;
    const y = this.uiPreferences.recordingPillPosition?.y ?? defaultY;

    const isProd = !MAIN_WINDOW_VITE_DEV_SERVER_URL;
    const preloadPath = isProd
      ? path.join(app.getAppPath(), ".vite", "build", "preload.js")
      : path.join(__dirname, "preload.js");

    this.recordingPillWindow = new BrowserWindow({
      width,
      height,
      x,
      y,
      minWidth: width,
      minHeight: height,
      maxWidth: width,
      maxHeight: height,
      frame: false,
      transparent: true,
      hasShadow: true,
      resizable: false,
      movable: true,
      fullscreenable: false,
      minimizable: false,
      maximizable: false,
      closable: false,
      focusable: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    this.recordingPillWindow.setAlwaysOnTop(true, "floating");
    this.recordingPillWindow.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
    });

    this.recordingPillWindow.on("moved", () => {
      if (!this.recordingPillWindow || this.recordingPillWindow.isDestroyed()) {
        return;
      }
      const [nextX, nextY] = this.recordingPillWindow.getPosition();
      this.uiPreferences = {
        ...this.uiPreferences,
        recordingPillPosition: { x: nextX, y: nextY },
      };
      this.persistUiPreferences();
    });

    this.recordingPillWindow.on("closed", () => {
      this.recordingPillWindow = null;
    });

    if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
      this.recordingPillWindow.loadURL(
        `${MAIN_WINDOW_VITE_DEV_SERVER_URL}?overlay=recording-pill`
      );
    } else {
      this.recordingPillWindow.loadURL(
        "collabute-app://./index.html?overlay=recording-pill"
      );
    }

    this.recordingPillWindow.once("ready-to-show", () => {
      this.recordingPillWindow?.showInactive();
    });
  }

  async initialize(): Promise<void> {
    if (process.defaultApp) {
      if (process.argv.length >= 2) {
        app.setAsDefaultProtocolClient("collabute", process.execPath, [
          path.resolve(process.argv[1]),
        ]);
      }
    } else {
      app.setAsDefaultProtocolClient("collabute");
    }

    app.on("open-url", (event, url) => {
      event.preventDefault();
      this.handleDeepLink(url);
    });

    const gotTheLock = app.requestSingleInstanceLock();
    if (!gotTheLock) {
      app.quit();
      return;
    }

    app.on("second-instance", (_, argv) => {
      const url = argv.find((arg) => arg.startsWith("collabute://"));
      if (url) {
        this.handleDeepLink(url);
      }
      if (this.mainWindow) {
        if (this.mainWindow.isMinimized()) this.mainWindow.restore();
        this.mainWindow.focus();
      }
    });

    app.on("ready", () => this.onReady());
    app.on("window-all-closed", () => this.onWindowAllClosed());
    app.on("activate", () => this.onActivate());
    app.on("before-quit", () => this.onBeforeQuit());

    const launchUrl = process.argv.find((arg) =>
      arg.startsWith("collabute://")
    );
    if (launchUrl) {
      app.whenReady().then(() => this.handleDeepLink(launchUrl));
    }
  }

  private handleDeepLink(url: string): void {
    try {
      const parsed = new URL(url);

      if (parsed.host === "auth" && parsed.pathname === "/callback") {
        this.authService.handleAuthCallback(url);
        if (this.mainWindow) {
          this.mainWindow.show();
          this.mainWindow.focus();
        }
      }

      // Handle Google OAuth callback: collabute://auth/google/callback?code=XXX
      if (parsed.host === "auth" && parsed.pathname === "/google/callback") {
        void this.handleGoogleOAuthCallback(parsed);
      }

      // Generic open/focus: collabute://open — used by integration success pages
      if (parsed.host === "open") {
        if (this.mainWindow) {
          this.mainWindow.show();
          this.mainWindow.focus();
        }
      }

      // Marketplace link claim: collabute://integrations/vercel/claim?pendingId=...
      if (parsed.host === "integrations" && parsed.pathname === "/vercel/claim") {
        void this.handleVercelPendingClaim(parsed);
      }

      // Billing: collabute://billing/success or collabute://billing/cancel
      if (parsed.host === "billing") {
        const path = parsed.pathname === "/" ? "" : parsed.pathname;
        if (path === "/success") {
          if (this.mainWindow) {
            this.mainWindow.webContents.send(IPC_CHANNELS.BILLING_SUCCESS, {
              sessionId: parsed.searchParams.get("session_id"),
            });
            this.mainWindow.show();
            this.mainWindow.focus();
          }
        } else if (path === "/cancel") {
          if (this.mainWindow) {
            this.mainWindow.webContents.send(IPC_CHANNELS.BILLING_CANCEL);
            this.mainWindow.show();
            this.mainWindow.focus();
          }
        }
      }
    } catch (error) {
      console.error("[App] Failed to handle deep link:", error);
    }
  }

  private async handleGoogleOAuthCallback(parsed: URL): Promise<void> {
    const code = parsed.searchParams.get("code");
    if (!code) {
      console.error("[App] Google OAuth callback missing code");
      return;
    }

    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) {
      console.error("[App] Not authenticated for Google OAuth callback");
      return;
    }

    const gatewayUrl = this.storageService.getResolvedApiUrl();

    try {
      const response = await fetch(`${gatewayUrl}/api/google-oauth/callback`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        body: JSON.stringify({ code }),
      });

      if (response.ok) {
        console.log("[App] Google OAuth connected successfully");
        // Notify renderer to refresh status
        if (this.mainWindow) {
          this.mainWindow.webContents.send(
            IPC_CHANNELS.GOOGLE_CALENDAR_CALLBACK,
            { success: true }
          );
          this.mainWindow.show();
          this.mainWindow.focus();
        }
      } else {
        const error = await response.text();
        console.error("[App] Google OAuth callback failed:", error);
        if (this.mainWindow) {
          this.mainWindow.webContents.send(
            IPC_CHANNELS.GOOGLE_CALENDAR_CALLBACK,
            { success: false, error }
          );
        }
      }
    } catch (error) {
      console.error("[App] Google OAuth callback error:", error);
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.GOOGLE_CALENDAR_CALLBACK,
          {
            success: false,
            error: error instanceof Error ? error.message : "Unknown error",
          }
        );
      }
    }
  }

  private async handleVercelPendingClaim(parsed: URL): Promise<void> {
    const pendingId = parsed.searchParams.get("pendingId");
    if (!pendingId) {
      console.error("[Vercel] Pending claim callback missing pendingId");
      return;
    }

    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) {
      this.notificationService.showNotification(
        "Vercel link requires sign-in",
        "Please sign in to Collabute, then retry linking your Vercel installation."
      );
      if (this.mainWindow) {
        this.mainWindow.show();
        this.mainWindow.focus();
      }
      return;
    }

    const serverUrl = this.storageService.getResolvedApiUrl();

    try {
      const response = await fetch(
        `${serverUrl}/api/vercel/oauth/pending/${encodeURIComponent(pendingId)}/claim`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        }
      );

      if (!response.ok) {
        const errorText = await response.text().catch(() => "Unknown error");
        console.error("[Vercel] Failed to claim pending link:", errorText);
        this.notificationService.showNotification(
          "Vercel link failed",
          "We could not link this Vercel installation. Open settings and try again."
        );
        if (this.mainWindow) {
          this.mainWindow.webContents.send(IPC_CHANNELS.INTEGRATION_CALLBACK, {
            provider: "vercel",
            success: false,
            error: errorText,
          });
          this.mainWindow.show();
          this.mainWindow.focus();
        }
        return;
      }

      await this.authService.refreshSession().catch(() => undefined);

      if (this.mainWindow) {
        this.mainWindow.webContents.send(IPC_CHANNELS.INTEGRATION_CALLBACK, {
          provider: "vercel",
          success: true,
        });
        this.mainWindow.show();
        this.mainWindow.focus();
      }

      this.notificationService.showNotification(
        "Vercel linked",
        "Your Vercel installation is now connected to Collabute."
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error("[Vercel] Pending claim failed:", message);
      this.notificationService.showNotification(
        "Vercel link failed",
        "Network error while linking Vercel. Please try again."
      );
      if (this.mainWindow) {
        this.mainWindow.webContents.send(IPC_CHANNELS.INTEGRATION_CALLBACK, {
          provider: "vercel",
          success: false,
          error: message,
        });
      }
    }
  }

  private async onReady(): Promise<void> {
    this.setupLogging();

    // Initialize PostHog logger for OpenTelemetry logs
    posthogLogger.initialize();

    registerIpcHandlers(
      this.permissionsService,
      this.storageService,
      this.recordingService,
      this.authService,
      this.notificationService,
      this.networkMonitor,
      {
        onUiPreferencesChanged: (preferences) => {
          const wasEnabled = this.uiPreferences.recordingPillEnabled;
          this.uiPreferences = preferences;
          if (!wasEnabled && preferences.recordingPillEnabled) {
            this.recordingPillDismissed = false;
          }
          this.syncRecordingPillVisibility();
        },
        onRecordingPillDismiss: () => {
          this.recordingPillDismissed = true;
          this.syncRecordingPillVisibility();
        },
      }
    );

    this.networkMonitor.start();
    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.NETWORK_GET_STATUS,
      () => this.networkMonitor.isOnline()
    );

    // Register custom protocol handler so the renderer can be served via collabute-app://
    // instead of file://. This gives the page a real origin so ES module scripts,
    // CSP 'self', and fetch() all work correctly in the packaged app.
    if (!MAIN_WINDOW_VITE_DEV_SERVER_URL) {
      const rendererBase = path.join(
        app.getAppPath(),
        ".vite",
        "renderer",
        MAIN_WINDOW_VITE_NAME
      );
      console.log("[Collabute] Renderer base for protocol:", rendererBase);

      protocol.handle("collabute-app", (request) => {
        const requestUrl = new URL(request.url);
        // Resolve the requested pathname relative to the renderer directory
        let pathname = decodeURIComponent(requestUrl.pathname);
        if (pathname.startsWith("/")) {
          pathname = pathname.slice(1);
        }
        if (pathname.startsWith("./")) {
          pathname = pathname.slice(2);
        }
        if (!pathname || pathname.endsWith("/")) {
          pathname = path.posix.join(pathname, "index.html");
        }

        const normalizedPath = path
          .normalize(pathname)
          .replace(/^([/\\])+/, "");
        const resolvedPath = path.resolve(rendererBase, normalizedPath);
        const rendererBaseResolved = path.resolve(rendererBase);

        if (
          normalizedPath.split(path.sep).includes("..") ||
          (resolvedPath !== rendererBaseResolved &&
            !resolvedPath.startsWith(rendererBaseResolved + path.sep))
        ) {
          console.warn(
            "[Collabute] Protocol blocked path traversal:",
            requestUrl.pathname
          );
          return new Response("Not found", { status: 404 });
        }

        console.log(
          "[Collabute] Protocol serving:",
          requestUrl.pathname,
          "→",
          resolvedPath
        );
        return net.fetch(pathToFileURL(resolvedPath).toString());
      });
    }

    // Set CSP via session headers (works for custom protocol, not just HTTP)
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          "Content-Security-Policy": [
            [
              "default-src 'self' data:",
              // In dev, Vite's React plugin injects an inline HMR preamble script
              `script-src 'self' 'unsafe-eval' https://*.posthog.com https://us.i.posthog.com https://eu.i.posthog.com https://us-assets.i.posthog.com https://eu-assets.i.posthog.com${MAIN_WINDOW_VITE_DEV_SERVER_URL ? " 'unsafe-inline'" : ""}`,
              "style-src 'self' 'unsafe-inline'",
              "connect-src 'self' https://api.workos.com https://*.workos.com https://*.posthog.com https://us.i.posthog.com wss://*.posthog.com ws://localhost:* wss://localhost:* http://localhost:* https://*.up.railway.app https://api.collabute.com https://*.collabute.com wss://api.collabute.com wss://*.collabute.com https://*.collabute.ai wss://*.collabute.ai",
              "img-src 'self' data: blob: https://*.workos.com https://*.workoscdn.com https://workoscdn.com https://*.googleusercontent.com https://cdn.workos.com https://lh3.googleusercontent.com https://*.posthog.com https://*.linear.app https://public.linear.app https://logo.clearbit.com",
              "font-src 'self' data: https://*.posthog.com",
              "worker-src 'self' blob:",
            ].join("; "),
          ],
        },
      });
    });

    // Set dock icon
    if (process.platform === "darwin" && app.dock) {
      const iconPath = app.isPackaged
        ? path.join(process.resourcesPath, "assets", "icons", "app-icon.png")
        : path.join(app.getAppPath(), "assets", "icons", "app-icon.png");
      const icon = nativeImage.createFromPath(iconPath);
      if (!icon.isEmpty()) {
        app.dock.setIcon(icon);
      }
    }

    await this.authService.initialize();

    if (this.authService.isAuthenticated()) {
      const user = this.authService.getCurrentUser();
      const tokens = this.authService.getTokens();
      if (user && tokens) {
        void this.connectUserNotifications(user.id, tokens.accessToken);
      }
    }

    // Start performance monitoring
    mainProcessMonitor.startMonitoring(60000); // Monitor every minute

    // Set up application menu with Check for Updates
    this.setupApplicationMenu();

    // Initialize auto-updater (check silently on startup)
    this.initializeUpdater();

    this.trayManager = new TrayManager(() => this.toggleMainWindow());
    this.createMainWindow();

    if (this.mainWindow) {
      this.notificationService.setMainWindow(this.mainWindow);
    }

    this.syncRecordingPillVisibility();
  }

  private createMainWindow(): void {
    // Guard: avoid duplicate windows when activate fires before onReady finishes
    // (macOS can emit activate while onReady is awaiting authService.initialize())
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      return;
    }

    const primaryDisplay = screen.getPrimaryDisplay();
    const { width: screenWidth, height: screenHeight } =
      primaryDisplay.workAreaSize;

    const windowWidth = 1200;
    const windowHeight = 800;

    // In production, resolve paths from app root so they work reliably inside asar
    const isProd = !MAIN_WINDOW_VITE_DEV_SERVER_URL;
    const preloadPath = isProd
      ? path.join(app.getAppPath(), ".vite", "build", "preload.js")
      : path.join(__dirname, "preload.js");
    const rendererPath = isProd
      ? path.join(
          app.getAppPath(),
          ".vite",
          "renderer",
          MAIN_WINDOW_VITE_NAME,
          "index.html"
        )
      : path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`);

    console.log("[Collabute] isProd:", isProd);
    console.log("[Collabute] Preload path:", preloadPath);
    console.log("[Collabute] Renderer path:", rendererPath);
    console.log("[Collabute] __dirname:", __dirname);
    console.log("[Collabute] app.getAppPath():", app.getAppPath());

    this.mainWindow = new BrowserWindow({
      width: windowWidth,
      height: windowHeight,
      x: Math.floor((screenWidth - windowWidth) / 2),
      y: Math.floor((screenHeight - windowHeight) / 2),
      minWidth: 800,
      minHeight: 600,
      titleBarStyle: "hiddenInset",
      vibrancy: "under-window",
      visualEffectState: "active",
      backgroundColor: "#00000000",
      show: false,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    // Diagnostic: log renderer load failures
    this.mainWindow.webContents.on(
      "did-fail-load",
      (_event, errorCode, errorDescription, validatedURL) => {
        console.error("[Collabute] did-fail-load:", {
          errorCode,
          errorDescription,
          validatedURL,
        });
      }
    );

    this.mainWindow.webContents.on("render-process-gone", (_event, details) => {
      console.error("[Collabute] render-process-gone:", details);
    });

    this.mainWindow.webContents.on("unresponsive", () => {
      console.warn("[Collabute] renderer unresponsive");
    });

    // Diagnostic: confirm when page finishes loading
    this.mainWindow.webContents.on("did-finish-load", () => {
      console.log("[Collabute] did-finish-load: renderer loaded successfully");
    });

    // Forward renderer console messages to main process stdout for debugging packaged apps
    this.mainWindow.webContents.on(
      "console-message",
      (_event, level, message, line, sourceId) => {
        const levelTag = ["VERBOSE", "INFO", "WARN", "ERROR"][level] ?? "LOG";
        console.log(`[Renderer:${levelTag}] ${message} (${sourceId}:${line})`);
      }
    );

    if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
      this.mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
    } else {
      // Use custom protocol instead of loadFile so ES module scripts work.
      // file:// has a null origin which breaks <script type="module"> in Chromium.
      this.mainWindow.loadURL("collabute-app://./index.html");
    }

    this.mainWindow.once("ready-to-show", () => {
      this.mainWindow?.show();
    });

    // Handle window close - cleanup resources before destruction
    this.mainWindow.on("close", (event) => {
      // On macOS, don't quit on window close - hide instead
      // BUT: allow closing if app is quitting (e.g., Cmd+Q)
      if (
        process.platform === "darwin" &&
        !this.isQuitting &&
        !updaterService.isInstallingUpdate()
      ) {
        event.preventDefault();
        this.mainWindow?.hide();
        return;
      }
      // On other platforms, or when quitting, cleanup before closing
      this.cleanupWindow();
    });

    this.mainWindow.on("closed", () => {
      // Cleanup IPC handlers associated with this window
      if (this.mainWindow) {
        ipcHandlerRegistry.cleanupWindow(this.mainWindow.id);
      }
      this.mainWindow = null;
    });

    // Intercept new window requests (popups) and open OAuth URLs in system browser
    this.mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      const oauthDomains = [
        "accounts.google.com",
        "api.workos.com",
        "auth.workos.com",
        "pipes.workos.com",
      ];
      const urlObj = new URL(url);
      if (oauthDomains.some((domain) => urlObj.hostname.includes(domain))) {
        shell.openExternal(url);
        return { action: "deny" };
      }
      // Allow other popups to open normally
      return { action: "allow" };
    });

    // Also intercept navigation to OAuth URLs within the window
    this.mainWindow.webContents.on("will-navigate", (event, url) => {
      const oauthDomains = [
        "accounts.google.com",
        "api.workos.com",
        "auth.workos.com",
        "pipes.workos.com",
      ];
      try {
        const urlObj = new URL(url);
        if (oauthDomains.some((domain) => urlObj.hostname.includes(domain))) {
          event.preventDefault();
          shell.openExternal(url);
        }
      } catch {
        // Invalid URL, let it proceed
      }
    });

    if (process.env.NODE_ENV === "development" || debugElectron) {
      this.mainWindow.webContents.openDevTools({ mode: "detach" });
    }
  }

  private setupLogging(): void {
    try {
      const logsDir = path.join(app.getPath("userData"), "logs");
      fs.mkdirSync(logsDir, { recursive: true });
      const logFile = path.join(logsDir, "main.log");
      this.logStream = fs.createWriteStream(logFile, { flags: "a" });
      console.log("[Collabute] Log file:", logFile);

      const write = (level: string, args: unknown[]) => {
        const line = `[${new Date().toISOString()}] [${level}] ${args
          .map((arg) =>
            typeof arg === "string" ? arg : JSON.stringify(arg, null, 2)
          )
          .join(" ")}\n`;
        this.logStream?.write(line);
      };

      const orig = {
        log: console.log,
        warn: console.warn,
        error: console.error,
      };

      console.log = (...args: unknown[]) => {
        write("INFO", args);
        orig.log(...args);
      };
      console.warn = (...args: unknown[]) => {
        write("WARN", args);
        orig.warn(...args);
      };
      console.error = (...args: unknown[]) => {
        write("ERROR", args);
        orig.error(...args);
      };
    } catch (error) {
      console.error("[Collabute] Failed to initialize logging:", error);
    }
  }

  private toggleMainWindow(): void {
    if (!this.mainWindow) {
      this.createMainWindow();
      return;
    }

    if (this.mainWindow.isVisible()) {
      this.mainWindow.hide();
    } else {
      this.mainWindow.show();
      this.mainWindow.focus();
    }
  }

  private onWindowAllClosed(): void {
    if (process.platform !== "darwin") {
      app.quit();
    }
  }

  private onActivate(): void {
    // If no windows exist, create a new one
    if (BrowserWindow.getAllWindows().length === 0) {
      this.createMainWindow();
      return;
    }

    // If main window exists but is hidden, show it
    if (this.mainWindow && !this.mainWindow.isVisible()) {
      this.mainWindow.show();
      this.mainWindow.focus();
    } else if (this.mainWindow) {
      // Window exists and is visible, just focus it
      this.mainWindow.focus();
    }
  }

  private cleanupWindow(): void {
    // Cleanup resources before window closes
    // Note: Don't destroy services here as they're shared
    // Just cleanup window-specific resources
    if (this.mainWindow) {
      ipcHandlerRegistry.cleanupWindow(this.mainWindow.id);
      ipcBroadcaster.cleanup();
    }
  }

  private setupApplicationMenu(): void {
    const isMac = process.platform === "darwin";

    const template: Electron.MenuItemConstructorOptions[] = [
      // App menu (macOS only)
      ...(isMac
        ? [
            {
              label: app.name,
              submenu: [
                { role: "about" as const },
                { type: "separator" as const },
                {
                  label: "Check for Updates...",
                  click: () => this.checkForUpdatesManual(),
                },
                { type: "separator" as const },
                { role: "services" as const },
                { type: "separator" as const },
                { role: "hide" as const },
                { role: "hideOthers" as const },
                { role: "unhide" as const },
                { type: "separator" as const },
                { role: "quit" as const },
              ],
            },
          ]
        : []),
      // Edit menu
      {
        label: "Edit",
        submenu: [
          { role: "undo" },
          { role: "redo" },
          { type: "separator" },
          { role: "cut" },
          { role: "copy" },
          { role: "paste" },
          ...(isMac
            ? [
                { role: "pasteAndMatchStyle" as const },
                { role: "delete" as const },
                { role: "selectAll" as const },
              ]
            : [
                { role: "delete" as const },
                { type: "separator" as const },
                { role: "selectAll" as const },
              ]),
        ],
      },
      // View menu
      {
        label: "View",
        submenu: [
          { role: "reload" },
          { role: "forceReload" },
          { role: "toggleDevTools" },
          { type: "separator" },
          { role: "resetZoom" },
          { role: "zoomIn" },
          { role: "zoomOut" },
          { type: "separator" },
          { role: "togglefullscreen" },
        ],
      },
      // Window menu
      {
        label: "Window",
        submenu: [
          { role: "minimize" },
          { role: "zoom" },
          ...(isMac
            ? [
                { type: "separator" as const },
                { role: "front" as const },
                { type: "separator" as const },
                { role: "window" as const },
              ]
            : [{ role: "close" as const }]),
        ],
      },
      // Help menu (non-Mac platforms get Check for Updates here)
      {
        role: "help",
        submenu: [
          {
            label: "Learn More",
            click: () => shell.openExternal("https://collabute.com"),
          },
          ...(!isMac
            ? [
                { type: "separator" as const },
                {
                  label: "Check for Updates...",
                  click: () => this.checkForUpdatesManual(),
                },
              ]
            : []),
        ],
      },
    ];

    const menu = Menu.buildFromTemplate(template);
    Menu.setApplicationMenu(menu);
  }

  private initializeUpdater(): void {
    // Set main window for dialogs when available
    if (this.mainWindow) {
      updaterService.setMainWindow(this.mainWindow);
    }

    // Listen for status changes to broadcast to renderer
    updaterService.on("status-changed", (status) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(IPC_CHANNELS.UPDATE_STATUS_CHANGED, status);
      }
    });

    // Check for updates silently on startup (after a short delay)
    setTimeout(() => {
      updaterService.checkForUpdates(true).catch((err) => {
        console.error("[App] Startup update check failed:", err);
      });
    }, 5000);
  }

  private async checkForUpdatesManual(): Promise<void> {
    const status = await updaterService.checkForUpdates(false);

    if (status.status === "not-available") {
      await updaterService.showNoUpdateDialog();
    } else if (status.status === "available") {
      await updaterService.downloadUpdate();
    }
  }

  private onBeforeQuit(): void {
    // Mark that we're quitting - this allows window close to proceed on macOS
    this.isQuitting = true;
    if (this.recordingPillWindow && !this.recordingPillWindow.isDestroyed()) {
      this.recordingPillWindow.destroy();
      this.recordingPillWindow = null;
    }

    // Cleanup all services and resources
    this.recordingService.destroy();
    this.authService.destroy();
    this.userNotificationClient.destroy();
    this.trayManager?.destroy();
    // Cleanup all IPC handlers
    ipcHandlerRegistry.cleanupAll();
    // Cleanup all timers
    timerRegistry.clearAll();
    // Cleanup IPC broadcaster
    ipcBroadcaster.cleanup();
    // Stop performance monitoring
    mainProcessMonitor.stopMonitoring();
    // Shutdown PostHog logger
    void posthogLogger.shutdown();
  }

  getMainWindow(): BrowserWindow | null {
    return this.mainWindow;
  }

  getTrayManager(): TrayManager | null {
    return this.trayManager;
  }

  getAuthService(): AuthService {
    return this.authService;
  }
}

const collabuteApp = new CollabuteApp();
collabuteApp.initialize();

export { collabuteApp };
