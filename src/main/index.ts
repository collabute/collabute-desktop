import { app, BrowserWindow, screen, shell } from "electron";
import started from "electron-squirrel-startup";
import path from "node:path";
import { registerIpcHandlers } from "./ipc/handlers";
import { PermissionsService } from "./services/permissions";
import { StorageService } from "./services/storage";
import { RecordingService } from "./services/recording";
import { AuthService } from "./services/auth";
import { GoogleCalendarService } from "./services/integrations/google-calendar.service";
import { NotificationService } from "./services/notification.service";
import { UserNotificationClient } from "./services/websocket/user-notification-client";
import { TrayManager } from "./tray/tray-manager";
import { IPC_CHANNELS } from "../shared/types";

// Fix GPU crashes on macOS - must be before app ready
app.commandLine.appendSwitch("disable-gpu-sandbox");
app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("disable-software-rasterizer");

if (started) {
  app.quit();
}

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string;
declare const MAIN_WINDOW_VITE_NAME: string;

class CollabuteApp {
  private mainWindow: BrowserWindow | null = null;
  private trayManager: TrayManager | null = null;
  private permissionsService: PermissionsService;
  private storageService: StorageService;
  private recordingService: RecordingService;
  private authService: AuthService;
  private googleCalendarService: GoogleCalendarService;
  private notificationService: NotificationService;
  private userNotificationClient: UserNotificationClient;

  constructor() {
    this.permissionsService = new PermissionsService();
    this.storageService = new StorageService();
    this.recordingService = new RecordingService();
    this.authService = new AuthService(this.storageService);

    // Initialize integration services
    const gatewayUrl = process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
    this.googleCalendarService = new GoogleCalendarService(
      this.storageService,
      {
        gatewayUrl,
      },
    );
    this.notificationService = new NotificationService(this.storageService);
    this.userNotificationClient = new UserNotificationClient();

    // Wire up notification click handler
    this.notificationService.on("notification-clicked", (data) => {
      if (data.type === "meeting-reminder" && data.meetingUrl) {
        // Open meeting URL in browser
        shell.openExternal(data.meetingUrl);
      }
    });

    // Wire up calendar reminder from WebSocket to notification service
    this.userNotificationClient.on("calendarReminder", (reminder) => {
      console.log("[CollabuteApp] Received calendar reminder:", reminder.title);
      void this.notificationService.showMeetingReminder(reminder);

      // Also send to renderer for UI updates
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.CALENDAR_EVENT_REMINDER,
          reminder,
        );
      }
    });

    // Connect to user notifications when auth state changes
    this.authService.on("authenticated", (data) => {
      console.log(
        "[CollabuteApp] User authenticated, connecting to notifications",
      );
      void this.connectUserNotifications(data.user.id, data.tokens.accessToken);

      // Trigger initial calendar sync if Google is connected
      if (data.googleConnected) {
        console.log(
          "[CollabuteApp] Google connected, triggering initial calendar sync",
        );
        void this.triggerInitialCalendarSync();
      }
    });

    this.authService.on("logout", () => {
      console.log(
        "[CollabuteApp] User logged out, disconnecting notifications",
      );
      void this.userNotificationClient.disconnect();
    });
  }

  private async connectUserNotifications(
    userId: string,
    token: string,
  ): Promise<void> {
    try {
      const wsUrl = process.env.COLLABUTE_WS_URL ?? "http://localhost:3001";
      await this.userNotificationClient.connect({
        serverUrl: wsUrl,
        token,
        userId,
      });
      console.log("[CollabuteApp] Connected to user notifications");
    } catch (error) {
      console.error(
        "[CollabuteApp] Failed to connect to user notifications:",
        error,
      );
    }
  }

  private async triggerInitialCalendarSync(): Promise<void> {
    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) return;

    const gatewayUrl = process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
    try {
      const response = await fetch(`${gatewayUrl}/api/calendar/sync`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });

      if (response.ok) {
        const result = await response.json();
        console.log("[CollabuteApp] Initial calendar sync completed:", result);
      } else {
        console.warn(
          "[CollabuteApp] Initial calendar sync failed:",
          response.status,
        );
      }
    } catch (error) {
      console.error("[CollabuteApp] Failed to trigger calendar sync:", error);
    }
  }

  async initialize(): Promise<void> {
    // Register as default protocol handler for collabute://
    if (process.defaultApp) {
      if (process.argv.length >= 2) {
        app.setAsDefaultProtocolClient("collabute", process.execPath, [
          path.resolve(process.argv[1]),
        ]);
      }
    } else {
      app.setAsDefaultProtocolClient("collabute");
    }

    // Handle deep link on macOS (when app is already running)
    app.on("open-url", (event, url) => {
      event.preventDefault();
      this.handleDeepLink(url);
    });

    // Handle deep link from argv (when app is launched via URL)
    const gotTheLock = app.requestSingleInstanceLock();
    if (!gotTheLock) {
      app.quit();
      return;
    }

    app.on("second-instance", (_, argv) => {
      // Handle Windows/Linux deep link
      const url = argv.find((arg) => arg.startsWith("collabute://"));
      if (url) {
        this.handleDeepLink(url);
      }

      // Focus window if it exists
      if (this.mainWindow) {
        if (this.mainWindow.isMinimized()) this.mainWindow.restore();
        this.mainWindow.focus();
      }
    });

    app.on("ready", () => this.onReady());
    app.on("window-all-closed", () => this.onWindowAllClosed());
    app.on("activate", () => this.onActivate());
    app.on("before-quit", () => this.onBeforeQuit());

    // Check if launched with deep link
    const launchUrl = process.argv.find((arg) =>
      arg.startsWith("collabute://"),
    );
    if (launchUrl) {
      app.whenReady().then(() => this.handleDeepLink(launchUrl));
    }
  }

  private handleDeepLink(url: string): void {
    console.log("[CollabuteApp] Handling deep link:", url);

    try {
      const parsed = new URL(url);

      // Handle auth callback
      if (parsed.host === "auth" && parsed.pathname === "/callback") {
        this.authService.handleAuthCallback(url);

        // Show and focus main window after auth
        if (this.mainWindow) {
          this.mainWindow.show();
          this.mainWindow.focus();
        }
        return;
      }

      // Handle Google Calendar integration callbacks
      if (parsed.host === "integrations") {
        if (parsed.pathname.startsWith("/google-calendar/")) {
          const result = this.googleCalendarService.handleCallback(url);
          console.log(
            "[CollabuteApp] Google Calendar callback result:",
            result,
          );

          // Notify renderer about the integration status change
          if (this.mainWindow) {
            this.mainWindow.webContents.send(
              IPC_CHANNELS.INTEGRATION_CALLBACK,
              {
                provider: "google-calendar",
                ...result,
              },
            );
            this.mainWindow.show();
            this.mainWindow.focus();
          }
        }
      }
    } catch (error) {
      console.error("[CollabuteApp] Failed to handle deep link:", error);
    }
  }

  private async onReady(): Promise<void> {
    // IMPORTANT: Register IPC handlers BEFORE creating window
    // to ensure handlers are available when renderer loads
    registerIpcHandlers(
      this.permissionsService,
      this.storageService,
      this.recordingService,
      this.authService,
      this.googleCalendarService,
      this.notificationService,
    );

    // Initialize auth state before showing window
    await this.authService.initialize();

    // If already authenticated, connect to notifications
    if (this.authService.isAuthenticated()) {
      const user = this.authService.getCurrentUser();
      const tokens = this.authService.getTokens();
      if (user && tokens) {
        void this.connectUserNotifications(user.id, tokens.accessToken);
      }
    }

    this.trayManager = new TrayManager(() => this.toggleMainWindow());
    this.createMainWindow();

    // Set main window reference for notification service
    if (this.mainWindow) {
      this.notificationService.setMainWindow(this.mainWindow);
    }
  }

  private createMainWindow(): void {
    const primaryDisplay = screen.getPrimaryDisplay();
    const { width: screenWidth, height: screenHeight } =
      primaryDisplay.workAreaSize;

    const windowWidth = 1200;
    const windowHeight = 800;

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
        preload: path.join(__dirname, "preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
      this.mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
    } else {
      this.mainWindow.loadFile(
        path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
      );
    }

    this.mainWindow.once("ready-to-show", () => {
      this.mainWindow?.show();
    });

    this.mainWindow.on("closed", () => {
      this.mainWindow = null;
    });

    if (process.env.NODE_ENV === "development") {
      this.mainWindow.webContents.openDevTools();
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
    if (BrowserWindow.getAllWindows().length === 0) {
      this.createMainWindow();
    }
  }

  private onBeforeQuit(): void {
    this.recordingService.destroy();
    this.authService.destroy();
    this.userNotificationClient.destroy();
    this.trayManager?.destroy();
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
