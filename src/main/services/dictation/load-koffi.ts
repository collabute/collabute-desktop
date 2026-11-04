import { createRequire } from "node:module";
import path from "node:path";
import type koffi from "koffi";

const runtimeRequire = createRequire(__filename);

/**
 * Koffi is a native addon, so the Vite main bundle leaves it external.
 * Packaged builds copy the package beside app.asar and place the binary at
 * Resources/koffi/<platform>_<arch>/koffi.node (darwin_arm64, win32_x64,
 * win32_arm64…), which is where Koffi looks. The binaries come from Koffi's
 * per-platform packages (@koromix/koffi-<platform>-<arch>); see
 * electron-builder.config.cjs.
 */
export function resolveKoffiModulePath(): string | null {
  const candidates = ["koffi"];
  if (process.resourcesPath) {
    candidates.push(path.join(process.resourcesPath, "koffi"));
  }

  for (const candidate of candidates) {
    try {
      return runtimeRequire.resolve(candidate);
    } catch {
      continue;
    }
  }
  return null;
}

export function loadKoffi(): typeof koffi | null {
  const modulePath = resolveKoffiModulePath();
  if (!modulePath) return null;

  try {
    return runtimeRequire(modulePath) as typeof koffi;
  } catch (error) {
    console.warn("[Dictation] koffi is unavailable", error);
    return null;
  }
}

/** Folder Koffi loads its native module from, e.g. `win32_x64`. */
export function koffiNativeDir(
  platform: string = process.platform,
  arch: string = process.arch
): string {
  return `${platform}_${arch}`;
}
