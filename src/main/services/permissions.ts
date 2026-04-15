import {
  dialog,
  shell,
  systemPreferences,
  Notification,
  BrowserWindow,
} from "electron";
import type {
  PermissionState,
  PermissionStatus,
  PermissionType,
} from "../../shared/types";
import { IPC_CHANNELS } from "../../shared/types";
import { AudioBridge } from "./audio/audio-bridge";

type MediaAccessType = "microphone" | "camera" | "screen";

export class PermissionsService {
  private monitoringInterval: ReturnType<typeof setInterval> | null = null;
  private lastState: PermissionState | null = null;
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

  async requestPermission(type: PermissionType): Promise<PermissionStatus> {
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
    // Check if notifications are supported on this platform
    if (!Notification.isSupported()) {
      return "denied";
    }

    // On macOS, we can check the permission status
    if (process.platform === "darwin") {
      // Notification.isSupported() returns true if the app can show notifications
      // The actual permission is managed by macOS and will prompt on first notification
      return "granted";
    }

    return "granted";
  }

  private async requestNotifications(): Promise<PermissionStatus> {
    if (!Notification.isSupported()) {
      return "denied";
    }

    // On macOS, showing a notification will trigger the permission prompt if needed
    // We'll show a test notification to trigger the permission
    if (process.platform === "darwin") {
      const { response } = await dialog.showMessageBox({
        type: "info",
        title: "Enable Notifications",
        message: "Collabute would like to send you notifications",
        detail:
          "You'll receive reminders before your meetings start. You can change this in System Preferences.",
        buttons: ["Enable", "Not Now"],
      });

      if (response === 0) {
        // Show a test notification to trigger macOS permission prompt
        const notification = new Notification({
          title: "Notifications Enabled",
          body: "You'll receive meeting reminders from Collabute",
          silent: true,
        });
        notification.show();
        return "granted";
      }

      return "denied";
    }

    return "granted";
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

    const isTrusted = systemPreferences.isTrustedAccessibilityClient(true);

    if (!isTrusted) {
      await dialog.showMessageBox({
        type: "info",
        title: "Accessibility Permission Required",
        message:
          "Collabute needs Accessibility permission to detect active meetings.",
        detail:
          "Please enable Collabute in System Preferences → Security & Privacy → Privacy → Accessibility.",
        buttons: ["Open System Preferences", "Later"],
      });
    }

    return isTrusted ? "granted" : "denied";
  }

  private async requestScreenRecording(): Promise<PermissionStatus> {
    if (process.platform !== "darwin") {
      return "granted";
    }

    const currentStatus = systemPreferences.getMediaAccessStatus("screen");

    if (currentStatus === "granted") {
      return "granted";
    }

    const { response } = await dialog.showMessageBox({
      type: "info",
      title: "Allow Meeting Audio on Your Mac",
      message:
        "Collabute needs Screen & System Audio Recording access to capture audio from Zoom, Meet, and Teams.",
      detail:
        "macOS controls this permission. Continue and Collabute will ask macOS for access first.\n\nIf access is still off after that, we'll open System Settings to the right page.",
      buttons: ["Continue", "Not Now"],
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
      title: "Finish In System Settings",
      message:
        "Turn on Screen & System Audio Recording for Collabute to continue.",
      detail:
        "We'll open Privacy & Security to the right page.\n\nIf Collabute is not listed yet, click + and add it from your Applications folder. You may need to quit and reopen Collabute after enabling it.",
      buttons: ["Open System Settings", "Later"],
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
   * Start monitoring permission changes.
   * Polls every 2 seconds and broadcasts changes via IPC.
   */
  startMonitoring(): void {
    if (this.monitoringInterval) {
      return; // Already monitoring
    }

    this.monitoringInterval = setInterval(async () => {
      const currentState = await this.checkAll();

      // Check if state changed
      if (this.hasStateChanged(currentState)) {
        this.lastState = currentState;
        this.broadcastPermissionChange(currentState);
      }
    }, 2000);
  }

  /**
   * Stop monitoring permission changes.
   */
  stopMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
  }

  /**
   * Check if permission state has changed from last known state.
   */
  private hasStateChanged(currentState: PermissionState): boolean {
    if (!this.lastState) {
      this.lastState = currentState;
      return false;
    }

    return (
      this.lastState.microphone !== currentState.microphone ||
      this.lastState.screen !== currentState.screen ||
      this.lastState.camera !== currentState.camera ||
      this.lastState.notifications !== currentState.notifications ||
      this.lastState.accessibility !== currentState.accessibility
    );
  }

  /**
   * Broadcast permission change to all renderer windows.
   */
  private broadcastPermissionChange(state: PermissionState): void {
    const windows = BrowserWindow.getAllWindows();
    for (const win of windows) {
      win.webContents.send(IPC_CHANNELS.PERMISSIONS_CHANGED, state);
    }
  }
}
