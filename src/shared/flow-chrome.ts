/**
 * Flow in Chrome: the Collabute extension that lets Flow work in the user's
 * own Chrome, where they're already signed in.
 */

export interface FlowChromeStatus {
  /** The extension is paired with this account. */
  connected: boolean;
  /** It checked in recently (Chrome is running and the extension is on). */
  online: boolean;
  /** Chrome Web Store page, when the listing is configured. */
  installUrl: string | null;
}

export type FlowChromeConnectResult =
  | { status: "connected" }
  | { status: "cancelled" }
  | { status: "failed"; error: string };

/**
 * Status from the gateway (paired? Store page) and the agent service (is the
 * extension's socket up right now).
 */
export function parseFlowChromeStatus(companion: unknown, presence: unknown): FlowChromeStatus {
  const body = (companion && typeof companion === "object" ? companion : {}) as Record<string, unknown>;
  const chrome = (presence as { chrome?: { online?: unknown } } | null)?.chrome;
  const connected = body.connected === true;
  return {
    connected,
    online: connected && chrome?.online === true,
    installUrl: typeof body.installUrl === "string" ? body.installUrl : null,
  };
}

/**
 * The link the extension opens to be paired:
 * `<scheme>://flow-chrome/installed?ext=<extension id>&nonce=<one-time nonce>`.
 * The extension's own page collects the code made for the nonce, so this
 * works in any Chromium browser (Chrome, Arc, Brave, Edge, Aside…).
 */
export function parseFlowChromeInstalledLink(
  url: URL
): { extensionId: string; nonce: string | null } | null {
  if (url.host !== "flow-chrome" || url.pathname !== "/installed") return null;
  const ext = url.searchParams.get("ext") ?? "";
  if (!/^[a-p]{32}$/.test(ext)) return null;
  const nonce = url.searchParams.get("nonce") ?? "";
  return { extensionId: ext, nonce: /^[A-Za-z0-9_-]{32,128}$/.test(nonce) ? nonce : null };
}
