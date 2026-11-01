import type { FlowChromeStatus } from "@shared/flow-chrome";

/** What every Connect Chrome surface shows when the status can't be read. */
export const FLOW_CHROME_NOT_CONNECTED: FlowChromeStatus = {
  connected: false,
  online: false,
  installUrl: null,
};

/**
 * - `connected`: paired and Chrome is up, Flow can work there now.
 * - `chrome-closed`: paired, but Chrome (or the extension) isn't running.
 * - `not-connected`: never paired, or the status couldn't be read.
 */
export type FlowChromeConnectionState =
  | "connected"
  | "chrome-closed"
  | "not-connected";

export function flowChromeConnectionState(
  status: FlowChromeStatus
): FlowChromeConnectionState {
  if (status.connected && status.online) return "connected";
  if (status.connected) return "chrome-closed";
  return "not-connected";
}

/** Where a Connect Chrome action was offered, for analytics. */
export type FlowChromeSurface = "onboarding" | "sidebar" | "settings";

export interface FlowChromeStatusSource {
  getStatus: () => Promise<FlowChromeStatus>;
  onStatus: (callback: (status: FlowChromeStatus) => void) => () => void;
}

/**
 * Reads the status once and follows live updates. A failed read counts as
 * not connected, so the Connect action still shows (offline, signed out, or
 * the gateway is down). A live update that lands before the first read wins
 * over that read, which may be older. Returns the unsubscribe.
 */
export function watchFlowChromeStatus(
  source: FlowChromeStatusSource | undefined,
  onChange: (status: FlowChromeStatus) => void
): () => void {
  if (!source) {
    onChange(FLOW_CHROME_NOT_CONNECTED);
    return () => {};
  }

  let active = true;
  let heardLive = false;
  let unsubscribe: () => void = () => {};
  try {
    unsubscribe = source.onStatus((status) => {
      if (!active) return;
      heardLive = true;
      onChange(status);
    });
  } catch {
    // No live updates; the first read still counts.
  }

  const settle = (status: FlowChromeStatus) => {
    if (active && !heardLive) onChange(status);
  };
  try {
    source.getStatus().then(settle, () => settle(FLOW_CHROME_NOT_CONNECTED));
  } catch {
    settle(FLOW_CHROME_NOT_CONNECTED);
  }

  return () => {
    active = false;
    unsubscribe();
  };
}
