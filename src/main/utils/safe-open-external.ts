import { shell } from "electron";

const BLOCKED_PROTOCOLS = new Set(["file:", "javascript:", "data:"]);
const ALLOWED_CUSTOM_PROTOCOLS = new Set(["zoommtg:", "zoomus:", "msteams:"]);

export function isSafeExternalUrl(input: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return false;
  }

  if (BLOCKED_PROTOCOLS.has(parsed.protocol)) return false;
  if (parsed.protocol === "https:") return true;
  return ALLOWED_CUSTOM_PROTOCOLS.has(parsed.protocol);
}

export async function safeOpenExternal(input: string): Promise<boolean> {
  if (!isSafeExternalUrl(input)) {
    console.warn("[Security] Blocked unsafe external URL:", input);
    return false;
  }

  await shell.openExternal(input);
  return true;
}
