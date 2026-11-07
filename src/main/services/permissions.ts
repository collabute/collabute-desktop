import {
  app,
  dialog,
  shell,
  systemPreferences,
  Notification,
  BrowserWindow,
} from "electron";
import { execFileSync } from "node:child_process";
import path from "node:path";
import type {
  PermissionState,
  PermissionStatus,
  PermissionType,
} from "../../shared/types";
import { IPC_CHANNELS } from "../../shared/types";
import { AudioBridge } from "./audio/audio-bridge";
import { PermissionMonitor } from "./permission-monitor";
import { readMacNotificationPermissionStatus } from "../lib/get-mac-notification-auth-status";
import { requestMacNotificationPermission } from "../lib/request-mac-notification-permission";
import { requestMacAccessibility } from "../lib/request-mac-accessibility";
import { tMain } from "../i18n";

type MediaAccessType = "microphone" | "camera" | "screen";

let cachedMacBundleId: string | null | undefined;

/**
 * Bundle id of the RUNNING app (com.github.Electron in dev, the packaged id
 * otherwise). process.env.__CFBundleIdentifier is inherited from the parent
 * process (e.g. the IDE that spawned `electron-forge start`), so read our own
 * Info.plist instead.
 */
function getMacBundleId(): string | null {
  if (process.platform !== "darwin") {
    return null;
  }
  if (cachedMacBundleId !== undefined) {
    return cachedMacBundleId;
  }
  try {
    const infoPlist = path.resolve(
      path.dirname(process.execPath),
      "..",
      "Info.plist"
    );
    cachedMacBundleId =
      execFileSync(
        "/usr/bin/plutil",
        ["-extract", "CFBundleIdentifier", "raw", infoPlist],
        { encoding: "utf8" }
      ).trim() || null;
  } catch (error) {
    console.warn("[Permissions] Failed to read own bundle id:", error);
    cachedMacBundleId = null;
  }
  return cachedMacBundleId;
}

const PERMISSIONS_POLL_INTERVAL_MS = 2000;

function hasPermissionStateChanged(
  previous: PermissionState,
  current: PermissionState
): boolean {
  return (
    previous.microphone !== current.microphone ||
    previous.screen !== current.screen ||
    previous.camera !== current.camera ||
    previous.notifications !== current.notifications ||
    previous.accessibility !== current.accessibility
  );
}

export class PermissionsService {
  private readonly monitor = new PermissionMonitor<PermissionState>({
    check: () => this.checkAll(),
    hasChanged: hasPermissionStateChanged,
    onChange: (state) => this.broadcastPermissionChange(state),
    intervalMs: PERMISSIONS_POLL_INTERVAL_MS,
    // Record the launch-time baseline right away, so a change made before the
    // first window focus (e.g. mic granted from dictation) is still broadcast.
    baselineWhen: app.whenReady(),
  });

  constructor() {
    this.watchWindowFocus();
  }

  async checkAll(): Promise<PermissionState> {
    const [microphone, screen, camera, notifications] = await Promise.all([
      this.checkPermission("microphone"),
      this.checkPermission("screen"),
      this.checkPermission("camera"),
      this.checkPermission("notifications"),
    ]);

    return {
      microphone,
      screen,
      camera,
      accessibility: this.checkAccessibility(),
      notifications,
    };
  }

  async checkPermission(type: PermissionType): Promise<PermissionStatus> {
    if (type === "notifications") {
      return this.checkNotifications();
    }

    if (type === "accessibility") {
      return this.checkAccessibility();
    }

    if (process.platform === "win32") {
      if (type === "screen") {
        // Windows screen/system-audio capture is session-granted at start time.
        return "granted";
      }
      const status = systemPreferences.getMediaAccessStatus(
        type as "microphone" | "camera"
      );
      return this.mapMediaAccessStatus(status);
    }

    if (process.platform !== "darwin") {
      return "unknown";
    }

    const status = systemPreferences.getMediaAccessStatus(
      type as MediaAccessType
    );
    return this.mapMediaAccessStatus(status);
  }

  /**
   * Request a permission, then re-check so a grant or deny is broadcast to
   * every window right away, whichever window asked.
   */
  requestPermission(type: PermissionType): Promise<PermissionStatus> {
    return this.monitor.checkAfter(() => this.requestPermissionOnce(type));
  }

  private async requestPermissionOnce(
    type: PermissionType
  ): Promise<PermissionStatus> {
    console.log("[Permissions] Requesting permission for:", type);

    if (type === "notifications") {
      return this.requestNotifications();
    }

    if (type === "accessibility") {
      return this.requestAccessibility();
    }

    if (process.platform === "win32") {
      if (type === "screen") {
        return "granted";
      }

      try {
        // askForMediaAccess is macOS-only in Electron.
        // On Windows, media access is controlled in OS privacy settings.
        this.openWindowsPrivacySettings(type as "microphone" | "camera");
        const status = systemPreferences.getMediaAccessStatus(
          type as "microphone" | "camera"
        );
        return this.mapMediaAccessStatus(status);
      } catch (error) {
        console.error(
          "[Permissions] Error requesting Windows media access:",
          error
        );
        const status = systemPreferences.getMediaAccessStatus(
          type as "microphone" | "camera"
        );
        return this.mapMediaAccessStatus(status);
      }
    }

    if (process.platform !== "darwin") {
      return "denied";
    }

    if (type === "screen") {
      return this.requestScreenRecording();
    }

    try {
      console.log("[Permissions] Calling askForMediaAccess for:", type);
      const granted = await systemPreferences.askForMediaAccess(
        type as "microphone" | "camera"
      );
      console.log("[Permissions] askForMediaAccess result:", granted);
      return granted ? "granted" : "denied";
    } catch (error) {
      console.error("[Permissions] Error in askForMediaAccess:", error);
      return "denied";
    }
  }

  private checkNotifications(): PermissionStatus {
    if (!Notification.isSupported()) {
      return "denied";
    }

    if (process.platform === "darwin") {
      return readMacNotificationPermissionStatus();
    }

    return "granted";
  }

  private async requestNotifications(): Promise<PermissionStatus> {
    if (!Notification.isSupported()) {
      return "denied";
    }

    if (process.platform !== "darwin") {
      return "granted";
    }

    let status = readMacNotificationPermissionStatus();

    // The os-bridge request is a *synchronous* wrapper around the async
    // UNUserNotificationCenter.requestAuthorization: it returns the stale
    // pre-request status (callMs ~= 0) and never surfaces the OS prompt on its
    // own. So when authorization is still undecided, drive the request through
    // Electron's Notification API — showing a notification is what makes macOS
    // register the app and present its first-run authorization prompt.
    if (status === "not-determined" || status === "unknown") {
      try {
        requestMacNotificationPermission(); // idempotent best-effort
      } catch (error) {
        console.warn(
          "[Permissions] Native notification request failed:",
          error
        );
      }

      try {
        new Notification({
          title: tMain("Collabute notifications"),
          body: tMain("You'll get a heads-up before meetings start."),
          silent: true,
        }).show();
      } catch (error) {
        console.warn(
          "[Permissions] Failed to surface notification prompt:",
          error
        );
      }

      // Give macOS a beat to resolve the authorization, then re-read.
      await new Promise((resolve) => setTimeout(resolve, 600));
      status = readMacNotificationPermissionStatus();
    }

    // If macOS still hasn't granted — the prompt was previously dismissed, or
    // notifications were only enabled for a different build (e.g. the
    // com.collabute.desktop.dev bundle) — open the Notifications pane so the
    // click is never a no-op. Permission is tracked per bundle id, so deep-link
    // to THIS build's entry when we can; landing on another build's entry is
    // exactly the mismatch that makes "but I enabled it" reports. The
    // permission monitor refreshes the badge once the user flips it on there.
    if (status !== "granted") {
      const bundleId = getMacBundleId();
      void shell.openExternal(
        bundleId
          ? `x-apple.systempreferences:com.apple.Notifications-Settings.extension?id=${bundleId}`
          : "x-apple.systempreferences:com.apple.preference.notifications"
      );
    }

    return status;
  }

  private checkAccessibility(): PermissionStatus {
    if (process.platform !== "darwin") {
      return "granted";
    }

    const isTrusted = systemPreferences.isTrustedAccessibilityClient(false);
    return isTrusted ? "granted" : "not-determined";
  }

  private async requestAccessibility(): Promise<PermissionStatus> {
    if (process.platform !== "darwin") {
      return "granted";
    }

    return requestMacAccessibility() ? "granted" : "not-determined";
  }

  private async requestScreenRecording(): Promise<PermissionStatus> {
    if (process.platform !== "darwin") {
      return "granted";
    }

    const currentStatus = systemPreferences.getMediaAccessStatus("screen");

    if (currentStatus === "granted") {
      return "granted";
    }

    if (currentStatus === "denied" || currentStatus === "restricted") {
      void shell.openExternal(
        "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture"
      );
      return this.checkPermission("screen");
    }

    const { response } = await dialog.showMessageBox({
      type: "info",
      title: tMain("Allow Meeting Audio on Your Mac"),
      message: tMain(
        "Collabute needs Screen & System Audio Recording access to capture audio from Zoom, Meet, and Teams."
      ),
      detail: tMain(
        "macOS controls this permission. Continue and Collabute will ask macOS for access first.\n\nIf access is still off after that, we'll open System Settings to the right page."
      ),
      buttons: [tMain("Continue"), tMain("Not Now")],
    });

    if (response !== 0) {
      return "not-determined";
    }

    const preflightStatus = await this.preflightScreenCapturePermission();
    if (preflightStatus === "granted") {
      return "granted";
    }

    const { response: fallbackResponse } = await dialog.showMessageBox({
      type: "info",
      title: tMain("Finish In System Settings"),
      message: tMain(
        "Turn on Screen & System Audio Recording for Collabute to continue."
      ),
      detail: tMain(
        "We'll open Privacy & Security to the right page.\n\nIf Collabute is not listed yet, click + and add it from your Applications folder. You may need to quit and reopen Collabute after enabling it."
      ),
      buttons: [tMain("Open System Settings"), tMain("Later")],
    });

    if (fallbackResponse === 0) {
      void shell.openExternal(
        "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture"
      );
    }

    return this.checkPermission("screen");
  }

  private async preflightScreenCapturePermission(): Promise<PermissionStatus> {
    const bridge = new AudioBridge();

    try {
      const result = await bridge.preflightScreenCapturePermission();
      if (result.granted) {
        return "granted";
      }

      const refreshedStatus = await this.checkPermission("screen");
      if (refreshedStatus === "granted") {
        return "granted";
      }

      return result.error ? "denied" : refreshedStatus;
    } catch (error) {
      console.error(
        "[Permissions] Screen capture permission preflight failed:",
        error
      );
      return this.checkPermission("screen");
    } finally {
      bridge.destroy();
    }
  }

  private openWindowsPrivacySettings(type: "microphone" | "camera"): void {
    const target =
      type === "camera"
        ? "ms-settings:privacy-webcam"
        : "ms-settings:privacy-microphone";
    void shell.openExternal(target).catch((error) => {
      console.warn(
        "[Permissions] Failed to open Windows privacy settings:",
        error
      );
    });
  }

  private mapMediaAccessStatus(
    status: "not-determined" | "granted" | "denied" | "restricted" | "unknown"
  ): PermissionStatus {
    switch (status) {
      case "granted":
        return "granted";
      case "denied":
        return "denied";
      case "restricted":
        return "restricted";
      case "not-determined":
        return "not-determined";
      default:
        return "unknown";
    }
  }

  async ensureRequiredPermissions(): Promise<{
    allGranted: boolean;
    missing: PermissionType[];
  }> {
    const state = await this.checkAll();
    const missing: PermissionType[] = [];

    if (state.microphone !== "granted") {
      missing.push("microphone");
    }
    if (state.screen !== "granted") {
      missing.push("screen");
    }

    return {
      allGranted: missing.length === 0,
      missing,
    };
  }

  /**
   * Start monitoring permission changes (polls every 2 seconds and broadcasts
   * changes via IPC). Reference-counted: each call must be paired with a
   * `stopMonitoring()`, and polling stops only when every caller has stopped.
   */
  startMonitoring(): void {
    this.monitor.start();
  }

  /**
   * Release one monitoring reference. Polling stops when none remain.
   */
  stopMonitoring(): void {
    this.monitor.stop();
  }

  /**
   * Re-check permissions whenever one of our windows gains focus (e.g. the
   * user comes back from System Settings) and broadcast any change. This
   * replaces an app-lifetime 2s poll; screens that need updates while the
   * user is elsewhere hold a monitoring reference instead.
   */
  private watchWindowFocus(): void {
    app.on("browser-window-focus", () => {
      void this.monitor.checkNow();
    });
  }

  private broadcastPermissionChange(state: PermissionState): void {
    const windows = BrowserWindow.getAllWindows();
    for (const win of windows) {
      win.webContents.send(IPC_CHANNELS.PERMISSIONS_CHANGED, state);
    }
  }
}
