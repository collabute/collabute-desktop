import type { NotificationPermissionStatus } from "@ban-dal/os-bridge";
import { createRequire } from "node:module";
import path from "node:path";

export type OsBridgeModule = {
  getNotificationPermissionStatus: () => NotificationPermissionStatus;
  requestMacNotificationPermission: () => NotificationPermissionStatus;
};

let cachedOsBridge: OsBridgeModule | null | undefined;
const runtimeRequire = createRequire(__filename);

export function getPackagedOsBridgeModulePath(
  resourcesPath: string,
  platform: NodeJS.Platform,
  arch: string
): string | null {
  if (platform !== "darwin" || (arch !== "arm64" && arch !== "x64")) {
    return null;
  }

  return path.join(resourcesPath, `os-bridge-darwin-${arch}`);
}

function isOsBridgeModule(
  bridge: Partial<OsBridgeModule>
): bridge is OsBridgeModule {
  return (
    typeof bridge.getNotificationPermissionStatus === "function" &&
    typeof bridge.requestMacNotificationPermission === "function"
  );
}

/**
 * Loads the notification bridge in development and from the native package
 * copied beside app.asar in packaged macOS builds.
 *
 * Electron Forge only ships the Vite bundle by default. Since native Node
 * addons cannot be bundled into that JavaScript file, the release build copies
 * the platform package into Contents/Resources and this loader uses it as the
 * packaged fallback.
 */
export function loadOsBridge(): OsBridgeModule | null {
  if (cachedOsBridge !== undefined) {
    return cachedOsBridge;
  }

  let packageLoadError: unknown;

  try {
    const bridge = runtimeRequire(
      "@ban-dal/os-bridge"
    ) as Partial<OsBridgeModule>;
    if (isOsBridgeModule(bridge)) {
      cachedOsBridge = bridge;
      return cachedOsBridge;
    }
  } catch (error) {
    packageLoadError = error;
  }

  const packagedModulePath = getPackagedOsBridgeModulePath(
    process.resourcesPath,
    process.platform,
    process.arch
  );

  if (packagedModulePath) {
    try {
      const bridge = runtimeRequire(
        packagedModulePath
      ) as Partial<OsBridgeModule>;
      if (isOsBridgeModule(bridge)) {
        cachedOsBridge = bridge;
        return cachedOsBridge;
      }
    } catch (error) {
      console.warn(
        "[Permissions] Packaged macOS bridge failed to load:",
        error
      );
    }
  }

  if (packageLoadError) {
    console.warn(
      "[Permissions] macOS notification bridge unavailable:",
      packageLoadError
    );
  } else {
    console.warn(
      "[Permissions] macOS notification bridge is missing required functions"
    );
  }

  cachedOsBridge = null;
  return null;
}
