import { app, shell } from "electron";

const BLOCKED_PROTOCOLS = new Set(["file:", "javascript:", "data:"]);
const ALLOWED_CUSTOM_PROTOCOLS = new Set(["zoommtg:", "zoomus:", "msteams:"]);
const LOCALHOST_NAMES = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function isLoopbackHostname(hostname: string): boolean {
  if (LOCALHOST_NAMES.has(hostname)) return true;
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname);
}

function isLocalDesktopAuthUrl(parsed: URL): boolean {
  return (
    parsed.protocol === "http:" &&
    isLoopbackHostname(parsed.hostname) &&
    parsed.pathname === "/api/auth/desktop/login"
  );
}

function isLocalDevelopmentHttpUrl(parsed: URL): boolean {
  return (
    !app.isPackaged &&
    parsed.protocol === "http:" &&
    isLoopbackHostname(parsed.hostname)
  );
}

export function isSafeExternalUrl(input: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return false;
  }

  if (BLOCKED_PROTOCOLS.has(parsed.protocol)) return false;
  if (parsed.protocol === "https:") return true;
  if (isLocalDesktopAuthUrl(parsed)) return true;
  if (isLocalDevelopmentHttpUrl(parsed)) return true;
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
