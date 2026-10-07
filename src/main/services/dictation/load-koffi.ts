import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import type koffi from "koffi";

const runtimeRequire = createRequire(__filename);

/**
 * Koffi is a native addon, so the Vite main bundle leaves it external.
 * Packaged builds copy the package beside app.asar and place the binary at
 * Resources/koffi/darwin_<arch>/koffi.node, which is where Koffi looks.
 */
export function resolveKoffiModulePath(): string | null {
  ensurePackagedBinary();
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

function ensurePackagedBinary(): void {
  if (!process.resourcesPath || process.platform !== "darwin") return;

  const triplet = `darwin_${process.arch}`;
  const target = path.join(
    process.resourcesPath,
    "koffi",
    triplet,
    "koffi.node"
  );
  if (fs.existsSync(target)) return;

  const source = path.join(process.resourcesPath, triplet, "koffi.node");
  if (!fs.existsSync(source)) return;

  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
}
