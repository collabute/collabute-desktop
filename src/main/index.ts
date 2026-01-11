import { app, BrowserWindow, screen, shell } from "electron";
import started from "electron-squirrel-startup";
import path from "node:path";
import { registerIpcHandlers } from "./ipc/handlers";
import { PermissionsService } from "./services/permissions";
import { StorageService } from "./services/storage";
import { RecordingService } from "./services/recording";
import { AuthService } from "./services/auth";
import { NotificationService } from "./services/notification.service";
import { UserNotificationClient } from "./services/websocket/user-notification-client";
import { TrayManager } from "./tray/tray-manager";
import { IPC_CHANNELS } from "../shared/types";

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
  private notificationService: NotificationService;
  private userNotificationClient: UserNotificationClient;

  constructor() {
    this.permissionsService = new PermissionsService();
    this.storageService = new StorageService();
    this.recordingService = new RecordingService();
    this.authService = new AuthService(this.storageService);
    this.notificationService = new NotificationService(this.storageService);
    this.userNotificationClient = new UserNotificationClient();

    this.notificationService.on("notification-clicked", (data) => {
      if (data.type === "meeting-reminder" && data.meetingUrl) {
        shell.openExternal(data.meetingUrl);
      }
    });

    this.userNotificationClient.on("calendarReminder", (reminder) => {
      void this.notificationService.showMeetingReminder(reminder);
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.CALENDAR_EVENT_REMINDER,
          reminder,
        );
      }
    });

    this.authService.on("authenticated", (data) => {
      void this.connectUserNotifications(data.user.id, data.tokens.accessToken);
      if (data.googleConnected) {
        void this.triggerInitialCalendarSync();
      }
    });

    this.authService.on("logout", () => {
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
    } catch (error) {
      console.error("[App] Failed to connect to notifications:", error);
    }
  }

  private async triggerInitialCalendarSync(): Promise<void> {
    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) return;

    const gatewayUrl = process.env.COLLABUTE_API_URL ?? "http://localhost:8080";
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
      arg.startsWith("collabute://"),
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
    } catch (error) {
      console.error("[App] Failed to handle deep link:", error);
    }
  }

  private async onReady(): Promise<void> {
    registerIpcHandlers(
      this.permissionsService,
      this.storageService,
      this.recordingService,
      this.authService,
      this.notificationService,
    );

    await this.authService.initialize();

    if (this.authService.isAuthenticated()) {
      const user = this.authService.getCurrentUser();
      const tokens = this.authService.getTokens();
      if (user && tokens) {
        void this.connectUserNotifications(user.id, tokens.accessToken);
      }
    }

    this.trayManager = new TrayManager(() => this.toggleMainWindow());
    this.createMainWindow();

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
