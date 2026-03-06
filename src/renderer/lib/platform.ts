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
