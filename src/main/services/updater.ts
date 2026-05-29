import { autoUpdater, UpdateInfo, ProgressInfo } from "electron-updater";
import { app, BrowserWindow, dialog } from "electron";
import { EventEmitter } from "events";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { UpdateStatus } from "../../shared/types";

const BUILD_TIME_ENV = {
  COLLABUTE_UPDATE_URL: process.env.COLLABUTE_UPDATE_URL,
  COLLABUTE_UPDATE_BASE_URL: process.env.COLLABUTE_UPDATE_BASE_URL,
  COLLABUTE_RELEASE_ENV: process.env.COLLABUTE_RELEASE_ENV,
} as const;

const UPDATER_CACHE_DIR_NAME =
  process.env.COLLABUTE_UPDATER_CACHE_DIR ?? "Collabute-updater";

/**
 * Service for managing application updates via electron-updater.
 * Supports checking for updates, downloading, and installing.
 */
export class UpdaterService extends EventEmitter {
  private status: UpdateStatus = { status: "idle" };
  private mainWindow: BrowserWindow | null = null;
  private isInstallInProgress = false;
  private configuredUpdateUrl: string | null = null;
  private hasRuntimeUpdateConfig = false;

  constructor() {
    super();
    this.setupAutoUpdater();
  }

  private setupAutoUpdater(): void {
    this.configuredUpdateUrl = this.resolveUpdateUrl();

    if (this.configuredUpdateUrl) {
      this.applyUpdateUrl(this.configuredUpdateUrl);
    } else {
      console.warn(
        "[Updater] Feed URL is not configured. Set COLLABUTE_UPDATE_BASE_URL or COLLABUTE_UPDATE_URL."
      );
    }

    // Don't auto-download - let user decide
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    // Windows artifacts are externally re-signed in CI, so avoid blockmap-based
    // differential downloads until the release pipeline guarantees matching metadata.
    autoUpdater.disableDifferentialDownload = process.platform === "win32";

    // Logging for debugging
    autoUpdater.logger = {
      info: (message) => console.log("[Updater] INFO:", message),
      warn: (message) => console.warn("[Updater] WARN:", message),
      error: (message) => console.error("[Updater] ERROR:", message),
      debug: (message) => console.log("[Updater] DEBUG:", message),
    };

    // Event handlers
    autoUpdater.on("checking-for-update", () => {
      console.log("[Updater] Checking for updates...");
      this.updateStatus({ status: "checking" });
    });

    autoUpdater.on("update-available", (info: UpdateInfo) => {
      console.log("[Updater] Update available:", info.version);
      this.updateStatus({
        status: "available",
        version: info.version,
      });
      this.emit("update-available", info);
    });

    autoUpdater.on("update-not-available", (info: UpdateInfo) => {
      console.log("[Updater] No update available. Current:", info.version);
      this.updateStatus({
        status: "not-available",
        version: info.version,
      });
      this.emit("update-not-available", info);
    });

    autoUpdater.on("download-progress", (progress: ProgressInfo) => {
      console.log(
        `[Updater] Download progress: ${progress.percent.toFixed(1)}%`
      );
      this.updateStatus({
        status: "downloading",
        progress: progress.percent,
      });
      this.emit("download-progress", progress);
    });

    autoUpdater.on("update-downloaded", (info: UpdateInfo) => {
      console.log("[Updater] Update downloaded:", info.version);
      this.updateStatus({
        status: "downloaded",
        version: info.version,
      });
      this.emit("update-downloaded", info);
      this.promptInstall(info);
    });

    autoUpdater.on("error", (error: Error) => {
      console.error("[Updater] Error:", error.message);
      this.updateStatus({
        status: "error",
        error: error.message,
      });
      this.emit("error", error);
    });
  }

  private updateStatus(newStatus: Partial<UpdateStatus>): void {
    this.status = { ...this.status, ...newStatus };
    this.emit("status-changed", this.status);
  }

  private async promptInstall(info: UpdateInfo): Promise<void> {
    const window = this.mainWindow ?? BrowserWindow.getFocusedWindow();

    const { response } = await dialog.showMessageBox(
      window ?? (undefined as never),
      {
        type: "info",
        title: "Update Ready",
        message: `Version ${info.version} has been downloaded.`,
        detail: "The update will be installed when you restart Collabute.",
        buttons: ["Restart Now", "Later"],
        defaultId: 0,
        cancelId: 1,
      }
    );

    if (response === 0) {
      this.quitAndInstall();
    }
  }

  /**
   * Set the main window for dialogs
   */
  setMainWindow(window: BrowserWindow): void {
    this.mainWindow = window;
  }

  private static readonly CHECK_TIMEOUT_MS = 30_000;

  private getRuntimeEnv(name: string): string | null {
    const runtimeValue = process.env[name];
    const buildValue = BUILD_TIME_ENV[name as keyof typeof BUILD_TIME_ENV];
    const envValue = runtimeValue ?? buildValue;
    if (typeof envValue !== "string") return null;
    const trimmed = envValue.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private normalizeUpdateUrl(url: string): string {
    const withoutYml = url.replace(/\/latest(?:-mac)?\.yml$/i, "");
    return withoutYml.replace(/\/+$/, "");
  }

  private extractUrlFromAppUpdateConfig(configPath: string): string | null {
    if (!existsSync(configPath)) return null;

    try {
      const content = readFileSync(configPath, "utf-8");
      const match = content.match(/^\s*url:\s*(.+)\s*$/m);
      if (!match || !match[1]) return null;
      const rawValue = match[1].trim().replace(/^['"]|['"]$/g, "");
      if (!rawValue) return null;
      const normalizedUrl = this.normalizeUpdateUrl(rawValue);
      if (/placeholder\.vercel-storage\.com/i.test(normalizedUrl)) {
        return null;
      }
      return normalizedUrl;
    } catch (error) {
      console.warn("[Updater] Failed to read app-update.yml:", error);
      return null;
    }
  }

  private writeRuntimeUpdateConfig(updateUrl: string): void {
    try {
      const updaterDir = join(app.getPath("userData"), "updater");
      mkdirSync(updaterDir, { recursive: true });

      const configPath = join(updaterDir, "app-update.yml");
      const configContent = [
        "provider: generic",
        `url: ${JSON.stringify(updateUrl)}`,
        "channel: latest",
        `updaterCacheDirName: ${UPDATER_CACHE_DIR_NAME}`,
        "",
      ].join("\n");

      writeFileSync(configPath, configContent, "utf-8");
      autoUpdater.updateConfigPath = configPath;
      this.hasRuntimeUpdateConfig = true;
      console.log("[Updater] Runtime update config written:", configPath);
    } catch (error) {
      this.hasRuntimeUpdateConfig = false;
      console.warn("[Updater] Failed to write runtime app-update.yml:", error);
    }
  }

  private applyUpdateUrl(updateUrl: string): void {
    this.writeRuntimeUpdateConfig(updateUrl);
    autoUpdater.setFeedURL({
      provider: "generic",
      url: updateUrl,
    });
    this.configuredUpdateUrl = updateUrl;
    console.log("[Updater] Feed URL configured:", updateUrl);
  }

  private resolveUpdateUrl(): string | null {
    const directUrl = this.getRuntimeEnv("COLLABUTE_UPDATE_URL");
    if (directUrl) {
      return this.normalizeUpdateUrl(directUrl);
    }

    const baseUrl = this.getRuntimeEnv("COLLABUTE_UPDATE_BASE_URL");
    if (baseUrl) {
      const releaseEnv =
        this.getRuntimeEnv("COLLABUTE_RELEASE_ENV") ?? "production";
      return `${this.normalizeUpdateUrl(baseUrl)}/${releaseEnv}`;
    }

    const appUpdateConfigPaths = [
      join(process.resourcesPath, "app-update.yml"),
      join(app.getAppPath(), "app-update.yml"),
      join(process.cwd(), "app-update.yml"),
    ];

    for (const configPath of appUpdateConfigPaths) {
      const configUrl = this.extractUrlFromAppUpdateConfig(configPath);
      if (configUrl) return configUrl;
    }

    return null;
  }

  /**
   * Check for updates (can be called manually or on startup)
   */
  async checkForUpdates(silent = false): Promise<UpdateStatus> {
    const updateUrl = this.resolveUpdateUrl();
    if (
      updateUrl &&
      (updateUrl !== this.configuredUpdateUrl || !this.hasRuntimeUpdateConfig)
    ) {
      this.applyUpdateUrl(updateUrl);
    }

    if (!updateUrl) {
      const message =
        "Update URL not configured. Set COLLABUTE_UPDATE_BASE_URL or COLLABUTE_UPDATE_URL.";
      console.log("[Updater] No update URL configured, skipping check");
      this.updateStatus({ status: "error", error: message });
      return this.status;
    }

    if (!app.isPackaged) {
      const message = "Updates are disabled in development builds";
      console.log(`[Updater] ${message}`);
      this.updateStatus({ status: "not-available", error: message });
      return this.status;
    }

    console.log("[Updater] Checking for updates at:", updateUrl);

    return new Promise((resolve) => {
      let isResolved = false;

      const cleanup = () => {
        autoUpdater.removeListener("update-available", onAvailable);
        autoUpdater.removeListener("update-not-available", onNotAvailable);
        autoUpdater.removeListener("error", onError);
      };

      const resolveStatus = (nextStatus: UpdateStatus) => {
        if (isResolved) return;
        isResolved = true;
        cleanup();
        clearTimeout(timeoutId);
        resolve(nextStatus);
      };

      const handleError = async (error: Error) => {
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        console.error("[Updater] Check failed:", errorMessage);
        this.updateStatus({ status: "error", error: errorMessage });

        if (!silent) {
          const window = this.mainWindow ?? BrowserWindow.getFocusedWindow();
          await dialog.showMessageBox(window ?? (undefined as never), {
            type: "error",
            title: "Update Check Failed",
            message: "Could not check for updates.",
            detail: errorMessage,
          });
        }

        resolveStatus(this.status);
      };

      const onAvailable = () => resolveStatus(this.status);
      const onNotAvailable = () => resolveStatus(this.status);
      const onError = (error: Error) => {
        void handleError(error);
      };

      autoUpdater.once("update-available", onAvailable);
      autoUpdater.once("update-not-available", onNotAvailable);
      autoUpdater.once("error", onError);

      const timeoutId = setTimeout(() => {
        if (isResolved) return;
        console.warn(
          "[Updater] Check timed out after",
          UpdaterService.CHECK_TIMEOUT_MS,
          "ms"
        );
        this.updateStatus({
          status: "error",
          error: "Update check timed out. Please check your connection.",
        });
        resolveStatus(this.status);
      }, UpdaterService.CHECK_TIMEOUT_MS);

      autoUpdater.checkForUpdates().catch((error) => {
        if (isResolved) return;
        const normalizedError =
          error instanceof Error ? error : new Error("Unknown error");
        void handleError(normalizedError);
      });
    });
  }

  /**
   * Download the available update
   */
  async downloadUpdate(): Promise<void> {
    console.log("[Updater] Starting download...");
    await autoUpdater.downloadUpdate();
  }

  /**
   * Quit and install the downloaded update.
   * isForceRunAfter: true ensures the app relaunches after install (fixes macOS restart not happening).
   */
  quitAndInstall(): void {
    this.isInstallInProgress = true;
    console.log("[Updater] Quitting and installing update...");
    autoUpdater.quitAndInstall(false, true);
  }

  /**
   * Whether an update install has started and app quit should be allowed.
   */
  isInstallingUpdate(): boolean {
    return this.isInstallInProgress;
  }

  /**
   * Get current update status
   */
  getStatus(): UpdateStatus {
    return this.status;
  }

  /**
   * Get current app version
   */
  getCurrentVersion(): string {
    return app.getVersion();
  }

  /**
   * Show dialog when no update is available (for manual check)
   */
  async showNoUpdateDialog(): Promise<void> {
    const window = this.mainWindow ?? BrowserWindow.getFocusedWindow();
    await dialog.showMessageBox(window ?? (undefined as never), {
      type: "info",
      title: "No Updates Available",
      message: "You're running the latest version.",
      detail: `Current version: ${this.getCurrentVersion()}`,
    });
  }

  /**
   * Show dialog when update is available (for manual check)
   */
  async showUpdateAvailableDialog(version?: string): Promise<boolean> {
    const window = this.mainWindow ?? BrowserWindow.getFocusedWindow();
    const { response } = await dialog.showMessageBox(
      window ?? (undefined as never),
      {
        type: "info",
        title: "Update Available",
        message: `Version ${version ?? "new"} is available.`,
        detail: `Current version: ${this.getCurrentVersion()}\n\nWould you like to download it now?`,
        buttons: ["Update Now", "Later"],
        defaultId: 0,
        cancelId: 1,
      }
    );

    return response === 0;
  }
}

// Singleton instance
export const updaterService = new UpdaterService();
