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

function isSafeSmsUrl(parsed: URL): boolean {
  if (parsed.protocol !== "sms:" || parsed.host || parsed.hash) return false;
  if (!/^\+?[0-9]{7,15}$/.test(parsed.pathname)) return false;

  const parameters = [...parsed.searchParams];
  if (parameters.length !== 1 || parameters[0]?.[0] !== "body") return false;

  const body = parameters[0][1];
  return body.length > 0 && body.length <= 160 && !/[\r\n]/.test(body);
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
  if (isSafeSmsUrl(parsed)) return true;
  if (isLocalDesktopAuthUrl(parsed)) return true;
  if (isLocalDevelopmentHttpUrl(parsed)) return true;
  return ALLOWED_CUSTOM_PROTOCOLS.has(parsed.protocol);
}

export function isHostnameAllowed(
  hostname: string,
  allowedDomains: readonly string[]
): boolean {
  const normalized = hostname.toLowerCase().replace(/\.$/, "");
  return allowedDomains.some((domain) => {
    const allowed = domain.toLowerCase().replace(/\.$/, "");
    return normalized === allowed || normalized.endsWith(`.${allowed}`);
  });
}

/** Scheme and host only: a refused URL can carry OAuth state or tokens. */
export function describeUrlForLog(input: string): string {
  try {
    const parsed = new URL(input);
    return parsed.host ? `${parsed.protocol}//${parsed.host}` : parsed.protocol;
  } catch {
    return "[unparseable URL]";
  }
}

export async function safeOpenExternal(input: string): Promise<boolean> {
  if (!isSafeExternalUrl(input)) {
    console.warn(
      "[Security] Blocked unsafe external URL:",
      describeUrlForLog(input)
    );
    return false;
  }

  await shell.openExternal(input);
  return true;
}
