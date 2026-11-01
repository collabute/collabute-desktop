import { useCallback, useEffect, useRef, useState } from "react";
import type {
  FlowChromeConnectResult,
  FlowChromeStatus,
} from "@shared/flow-chrome";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { FLOW_CHROME_EVENTS } from "@renderer/lib/analytics/events";
import {
  FLOW_CHROME_NOT_CONNECTED,
  flowChromeConnectionState,
  watchFlowChromeStatus,
  type FlowChromeConnectionState,
  type FlowChromeSurface,
} from "../lib/flow-chrome-status";

export interface FlowChromeStatusResult {
  status: FlowChromeStatus;
  state: FlowChromeConnectionState;
  /** False until the first read (or its failure) comes back. */
  loaded: boolean;
}

/**
 * Flow in Chrome's status, live. A failed read is "not connected", never
 * hidden, so every surface can still offer Connect.
 */
export function useFlowChromeStatus(): FlowChromeStatusResult {
  const [status, setStatus] = useState<FlowChromeStatus | null>(null);

  useEffect(
    () => watchFlowChromeStatus(window.collabute?.flowChrome, setStatus),
    []
  );

  const resolved = status ?? FLOW_CHROME_NOT_CONNECTED;
  return {
    status: resolved,
    state: flowChromeConnectionState(resolved),
    loaded: status !== null,
  };
}

export interface FlowChromeConnection {
  connecting: boolean;
  /** English from the main process; show it with translateServerLabel. */
  error: string | null;
  connect: () => Promise<FlowChromeConnectResult>;
}

const CONNECT_FAILED = "Couldn't connect Chrome. Try again.";

/**
 * Connect Chrome (installs from the Chrome Web Store and pairs, or brings a
 * closed Chrome back), tracked with the surface it was pressed on.
 */
export function useFlowChromeConnect(
  surface: FlowChromeSurface,
  state: FlowChromeConnectionState
): FlowChromeConnection {
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const connect = useCallback(async (): Promise<FlowChromeConnectResult> => {
    const reconnect = stateRef.current === "chrome-closed";
    trackEvent(FLOW_CHROME_EVENTS.CONNECT_CLICKED, { surface, reconnect });
    setError(null);
    setConnecting(true);
    let result: FlowChromeConnectResult;
    try {
      result = await window.collabute.flowChrome.connect();
    } catch {
      result = { status: "failed", error: CONNECT_FAILED };
    }
    setConnecting(false);
    if (result.status === "connected") {
      trackEvent(FLOW_CHROME_EVENTS.CONNECTED, { surface, reconnect });
    } else if (result.status === "failed") {
      setError(result.error);
      trackEvent(FLOW_CHROME_EVENTS.CONNECT_FAILED, {
        surface,
        reconnect,
        errorMessage: result.error,
      });
    }
    return result;
  }, [surface]);

  return { connecting, error, connect };
}

/** Tracks "prompt shown" once per mount, the first time `shown` is true. */
export function useTrackFlowChromePromptShown(
  surface: FlowChromeSurface,
  shown: boolean
): void {
  const trackedRef = useRef(false);
  useEffect(() => {
    if (!shown || trackedRef.current) return;
    trackedRef.current = true;
    trackEvent(FLOW_CHROME_EVENTS.PROMPT_SHOWN, { surface });
  }, [shown, surface]);
}
