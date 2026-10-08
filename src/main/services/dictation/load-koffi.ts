import { createRequire } from "node:module";
import path from "node:path";
import type koffi from "koffi";

const runtimeRequire = createRequire(__filename);

/**
 * Koffi is a native addon, so the Vite main bundle leaves it external.
 * Packaged builds copy the package beside app.asar and place the binary at
 * Resources/koffi/darwin_<arch>/koffi.node, which is where Koffi looks.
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
