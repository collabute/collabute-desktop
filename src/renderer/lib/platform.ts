import type { PermissionStatus } from "@shared/types";

export type RendererPlatform = "mac" | "windows" | "linux" | "unknown";

export function getRendererPlatform(): RendererPlatform {
  const ua = navigator.userAgent.toLowerCase();

  if (ua.includes("mac os") || ua.includes("macintosh")) {
    return "mac";
  }
  if (ua.includes("windows")) {
    return "windows";
  }
  if (ua.includes("linux")) {
    return "linux";
  }

  return "unknown";
}

export function isMacPlatform(): boolean {
  return getRendererPlatform() === "mac";
}

export function isWindowsPlatform(): boolean {
  return getRendererPlatform() === "windows";
}

/** Dictation and Flow run system-wide on macOS and Windows. */
export function isVoicePlatform(): boolean {
  const platform = getRendererPlatform();
  return platform === "mac" || platform === "windows";
}

/** Which key names voice shortcuts are shown with: Ctrl on Windows, ⌃ on the Mac. */
export function voiceKeyPlatform(): "mac" | "windows" {
  return isWindowsPlatform() ? "windows" : "mac";
}

/**
 * Windows never asks about the microphone: it's on or off in Privacy &
 * security, for every desktop app at once. Denied (or restricted by policy)
 * means that switch is off.
 */
export function isWindowsMicBlocked(
  status: PermissionStatus | undefined
): boolean {
  return status === "denied" || status === "restricted";
}
