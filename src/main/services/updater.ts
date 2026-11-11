import { autoUpdater, UpdateInfo, ProgressInfo } from "electron-updater";
import { app, BrowserWindow, dialog } from "electron";
import { EventEmitter } from "events";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type {
  UpdateAction,
  UpdateActionResult,
  UpdateError,
  UpdateStatus,
} from "../../shared/types";
import {
  createPublicUpdateError,
  getPublicUpdateError,
} from "../lib/get-public-update-error";
import { tMain } from "../i18n";
import { isNoUpdateFeedBuild } from "../lib/update-feed";
import { destroyUnclosableWindows } from "../lib/destroy-unclosable-windows";

/** Where an update action was started; native sources get native dialogs. */
export type UpdateSource = "app" | "native";

const PROGRESS_EMIT_INTERVAL_MS = 250;

const BUILD_TIME_ENV = {
  COLLABUTE_UPDATE_URL: process.env.COLLABUTE_UPDATE_URL,
  COLLABUTE_UPDATE_BASE_URL: process.env.COLLABUTE_UPDATE_BASE_URL,
  COLLABUTE_RELEASE_ENV: process.env.COLLABUTE_RELEASE_ENV,
  COLLABUTE_NO_UPDATE_FEED: process.env.COLLABUTE_NO_UPDATE_FEED,
} as const;

/**
 * A private test build (COLLABUTE_NO_UPDATE_FEED=1 at build time, see
 * .github/workflows/windows-test-build.yml) has no update feed, so it never
 * checks. Only the value baked into the bundle counts: a runtime variable
 * can't switch updates off in a release, or on in a test build.
 */
export const isUpdateFeedDisabled = (): boolean =>
  isNoUpdateFeedBuild(BUILD_TIME_ENV.COLLABUTE_NO_UPDATE_FEED);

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
  private lastHandledUpdaterError: Error | null = null;
  private activeAction: UpdateAction = "check";
  private downloadSource: UpdateSource = "app";
  private availableVersion: string | null = null;
  private lastProgressEmitAt = 0;
  private isInstallBlocked: () => boolean = () => false;
  private initialized = false;

  /**
   * Resolves the feed, writes the runtime update config and wires up
   * autoUpdater. Call it once `userData` is final: index.ts switches it per
   * environment after its imports run, so doing this at import time wrote
   * into the production app's folder from every other build. Safe to call
   * more than once.
   */
  initialize(): void {
    if (this.initialized) return;
    this.initialized = true;
    this.setupAutoUpdater();
  }

  private setupAutoUpdater(): void {
    if (isUpdateFeedDisabled()) {
      console.log(
        "[Updater] This build has no update feed; it never checks for updates."
      );
      return;
    }
    try {
      this.configuredUpdateUrl = this.resolveUpdateUrl();

      if (this.configuredUpdateUrl) {
        this.applyUpdateUrl(this.configuredUpdateUrl);
      } else {
        console.warn(
          "[Updater] Feed URL is not configured. Set COLLABUTE_UPDATE_BASE_URL or COLLABUTE_UPDATE_URL."
        );
      }
    } catch (error) {
      this.reportUpdaterError(error, "check");
    }

    // Don't auto-download - let user decide
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.disableDifferentialDownload = false;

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
      // Keep a known update visible while background checks re-run.
      if (this.status.status !== "available") {
        this.updateStatus({ status: "checking" });
      }
    });

    autoUpdater.on("update-available", (info: UpdateInfo) => {
      console.log("[Updater] Update available:", info.version);
      this.availableVersion = info.version;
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
      const now = Date.now();
      const isComplete = progress.percent >= 100;
      if (
        !isComplete &&
        now - this.lastProgressEmitAt < PROGRESS_EMIT_INTERVAL_MS
      ) {
        return;
      }
      this.lastProgressEmitAt = now;

      this.updateStatus({
        status: "downloading",
        progress: progress.percent,
        transferredBytes: progress.transferred,
        totalBytes: progress.total,
        bytesPerSecond: progress.bytesPerSecond,
        version: this.availableVersion ?? undefined,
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
      if (this.downloadSource === "native") {
        void this.promptInstall(info.version);
      }
    });

    autoUpdater.on("error", (error: Error) => {
      // macOS reports install failures asynchronously (Squirrel).
      if (this.activeAction === "install") {
        this.isInstallInProgress = false;
      }
      this.reportUpdaterError(error, this.activeAction);
    });
  }

  private updateStatus(newStatus: UpdateStatus): void {
    this.status = newStatus;
    if (newStatus.status !== "error") {
      this.lastHandledUpdaterError = null;
    }
    this.emit("status-changed", this.status);
  }

  private reportUpdaterError(
    error: unknown,
    failedAction: UpdateAction
  ): Extract<UpdateStatus, { status: "error" }> {
    const normalizedError =
      error instanceof Error ? error : new Error("Unknown updater error");

    if (
      normalizedError === this.lastHandledUpdaterError &&
      this.status.status === "error"
    ) {
      return this.status;
    }

    console.error("[Updater] Error:", normalizedError);
    this.lastHandledUpdaterError = normalizedError;

    const nextStatus = {
      status: "error",
      error: getPublicUpdateError(normalizedError),
      failedAction,
    } satisfies UpdateStatus;
    this.updateStatus(nextStatus);
    return nextStatus;
  }

  private showUpdateErrorDialog(error: UpdateError): void {
    const window = this.mainWindow ?? BrowserWindow.getFocusedWindow();
    void dialog
      .showMessageBox(window ?? (undefined as never), {
        type: "error",
        title: tMain("Update Failed"),
        message: error.message,
      })
      .catch((dialogError) => {
        console.error("[Updater] Failed to show error dialog:", dialogError);
      });
  }

  /**
   * Native "Restart now / Later" prompt, used only by the menu bar and tray path.
   */
  async promptInstall(version: string): Promise<void> {
    const window = this.mainWindow ?? BrowserWindow.getFocusedWindow();

    const { response } = await dialog.showMessageBox(
      window ?? (undefined as never),
      {
        type: "info",
        title: tMain("Update Ready"),
        message: tMain("Version {version} has been downloaded.", { version }),
        detail: tMain(
          "The update will be installed when you restart Collabute."
        ),
        buttons: [tMain("Restart Now"), tMain("Later")],
        defaultId: 0,
        cancelId: 1,
      }
    );

    if (response === 0) {
      this.quitAndInstall("native");
    }
  }

  /**
   * Set the main window for dialogs
   */
  setMainWindow(window: BrowserWindow): void {
    this.mainWindow = window;
  }

  /**
   * Blocks installs while `isBlocked` returns true (e.g. an active recording).
   */
  setInstallGuard(isBlocked: () => boolean): void {
    this.isInstallBlocked = isBlocked;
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
    if (!app.isPackaged) {
      // Updates are disabled in development builds; leave the disk alone.
      this.configuredUpdateUrl = updateUrl;
      return;
    }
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
    // A re-check would reset in-flight or finished download state.
    if (
      this.status.status === "downloading" ||
      this.status.status === "downloaded"
    ) {
      return this.status;
    }

    // No feed in this build: nothing to check, and nothing has gone wrong.
    if (isUpdateFeedDisabled()) {
      this.updateStatus({ status: "not-available" });
      return this.status;
    }
    if (!this.initialized) {
      console.warn("[Updater] Check skipped: updater is not initialized yet");
      return this.status;
    }

    this.activeAction = "check";
    let updateUrl: string | null;
    try {
      updateUrl = this.resolveUpdateUrl();
      if (
        updateUrl &&
        (updateUrl !== this.configuredUpdateUrl ||
          (app.isPackaged && !this.hasRuntimeUpdateConfig))
      ) {
        this.applyUpdateUrl(updateUrl);
      }
    } catch (error) {
      const status = this.reportUpdaterError(error, "check");
      if (!silent) {
        this.showUpdateErrorDialog(status.error);
      }
      return status;
    }

    if (!updateUrl) {
      return this.reportUpdaterError(
        new Error(
          "Update URL not configured. Set COLLABUTE_UPDATE_BASE_URL or COLLABUTE_UPDATE_URL."
        ),
        "check"
      );
    }

    if (!app.isPackaged) {
      console.log("[Updater] Updates are disabled in development builds");
      this.updateStatus({ status: "not-available" });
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

      const handleError = (error: unknown) => {
        const nextStatus = this.reportUpdaterError(error, "check");
        resolveStatus(nextStatus);
        if (!silent) {
          this.showUpdateErrorDialog(nextStatus.error);
        }
      };

      const onAvailable = () => resolveStatus(this.status);
      const onNotAvailable = () => resolveStatus(this.status);
      const onError = (error: Error) => {
        handleError(error);
      };

      autoUpdater.once("update-available", onAvailable);
      autoUpdater.once("update-not-available", onNotAvailable);
      autoUpdater.once("error", onError);

      const timeoutId = setTimeout(() => {
        if (isResolved) return;
        handleError(
          new Error(
            `Update check timed out after ${UpdaterService.CHECK_TIMEOUT_MS}ms`
          )
        );
      }, UpdaterService.CHECK_TIMEOUT_MS);

      autoUpdater.checkForUpdates().catch((error) => {
        if (isResolved) return;
        handleError(error);
      });
    });
  }

  /**
   * Download the available update. Safe to call repeatedly: joins an
   * in-flight download and no-ops once the update is downloaded.
   */
  async downloadUpdate(source: UpdateSource): Promise<UpdateActionResult> {
    if (this.status.status === "downloaded") {
      return { success: true };
    }
    if (this.status.status === "downloading") {
      if (source === "native") this.downloadSource = "native";
      return { success: true };
    }

    console.log("[Updater] Starting download...");
    this.activeAction = "download";
    this.downloadSource = source;
    this.lastProgressEmitAt = 0;
    this.updateStatus({
      status: "downloading",
      progress: 0,
      transferredBytes: 0,
      totalBytes: 0,
      bytesPerSecond: 0,
      version: this.availableVersion ?? undefined,
    });

    try {
      await autoUpdater.downloadUpdate();
      return { success: true };
    } catch (error) {
      const status = this.reportUpdaterError(error, "download");
      if (source === "native") this.showUpdateErrorDialog(status.error);
      return { success: false, error: status.error };
    }
  }

  /**
   * Quit and install the downloaded update.
   * isForceRunAfter: true ensures the app relaunches after install (fixes macOS restart not happening).
   */
  quitAndInstall(source: UpdateSource): UpdateActionResult {
    if (this.isInstallBlocked()) {
      const error = createPublicUpdateError("recording-active");
      if (source === "native") this.showUpdateErrorDialog(error);
      return { success: false, error };
    }

    try {
      this.activeAction = "install";
      this.isInstallInProgress = true;
      console.log("[Updater] Quitting and installing update...");
      // A window that can't be closed would cancel the close-all that comes
      // before the quit, leaving the app running without relaunching.
      const destroyed = destroyUnclosableWindows(BrowserWindow.getAllWindows());
      if (destroyed > 0) {
        console.log(
          `[Updater] Destroyed ${destroyed} unclosable window(s) before quitting`
        );
      }
      autoUpdater.quitAndInstall(false, true);
      return { success: true };
    } catch (error) {
      this.isInstallInProgress = false;
      const status = this.reportUpdaterError(error, "install");
      if (source === "native") this.showUpdateErrorDialog(status.error);
      return { success: false, error: status.error };
    }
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
      title: tMain("No Updates Available"),
      message: tMain("You're running the latest version."),
      detail: tMain("Current version: {version}", {
        version: this.getCurrentVersion(),
      }),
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
        title: tMain("Update Available"),
        message: version
          ? tMain("Version {version} is available.", { version })
          : tMain("A new version is available."),
        detail: `${tMain("Current version: {version}", {
          version: this.getCurrentVersion(),
        })}\n\n${tMain("Would you like to download it now?")}`,
        buttons: [tMain("Update Now"), tMain("Later")],
        defaultId: 0,
        cancelId: 1,
      }
    );

    return response === 0;
  }
}

// Singleton instance. Does nothing until index.ts calls initialize().
export const updaterService = new UpdaterService();
