import { useCallback, useEffect, useRef, useState } from "react";
import { onlineManager } from "@tanstack/react-query";
import { getApiUrl } from "@renderer/lib/api";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { CONNECTIVITY_EVENTS } from "@renderer/lib/analytics/events";
import { useNetworkStatus } from "./use-network-status";

const PROBE_TIMEOUT_MS = 3000;
const INITIAL_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30_000;
const ONLINE_HEARTBEAT_MS = 60_000;
// Number of consecutive failed probes before we treat the API as unreachable.
// A single slow or dropped /healthz response is not enough to degrade the UI.
const FAILURE_THRESHOLD = 3;

type ConnectivityState = {
  /** Machine is online AND the API is answering. */
  isConnected: boolean;
  /** The OS reports network connectivity (main-process NetworkMonitor / navigator). */
  isMachineOnline: boolean;
  /** Our API answered /healthz within the failure threshold. */
  isApiReachable: boolean;
  /** A probe is currently in flight. */
  isChecking: boolean;
  /** Manually re-check connectivity (used by the offline overlay's retry button). */
  retry: () => void;
};

export function useConnectivity(): ConnectivityState {
  const { isOnline: isMachineOnline, refresh: refreshNetworkStatus } =
    useNetworkStatus();
  // Start optimistic: never block the UI on first mount before a probe has had
  // a chance to run. The API is only marked unreachable after consecutive
  // failures, never on the first slow or dropped response.
  const [isApiReachable, setIsApiReachable] = useState(true);
  const [isChecking, setIsChecking] = useState(false);

  const backoffRef = useRef(INITIAL_BACKOFF_MS);
  const failuresRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // Mirror of isMachineOnline readable from callbacks without re-creating them,
  // so a scheduled probe never keeps looping after the OS reports offline.
  const machineOnlineRef = useRef(isMachineOnline);
  machineOnlineRef.current = isMachineOnline;

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const probeOnce = useCallback(async (): Promise<boolean> => {
    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;

    const timeoutId = window.setTimeout(
      () => controller.abort(),
      PROBE_TIMEOUT_MS
    );
    try {
      const response = await fetch(`${getApiUrl()}/healthz`, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });
      return response.ok;
    } catch {
      // getApiUrl() may throw for a misconfigured build, and fetch may reject
      // for timeouts/network errors. Either way this counts as one failure -
      // the threshold, not this single result, decides whether to degrade.
      return false;
    } finally {
      window.clearTimeout(timeoutId);
    }
  }, []);

  const runProbe = useCallback(async () => {
    setIsChecking(true);
    const ok = await probeOnce();
    setIsChecking(false);

    if (ok) {
      failuresRef.current = 0;
      backoffRef.current = INITIAL_BACKOFF_MS;
      setIsApiReachable(true);
      clearTimer();
      if (machineOnlineRef.current) {
        timerRef.current = window.setTimeout(() => {
          void runProbe();
        }, ONLINE_HEARTBEAT_MS);
      }
      return;
    }

    failuresRef.current += 1;
    if (failuresRef.current >= FAILURE_THRESHOLD) {
      setIsApiReachable(false);
    }
    backoffRef.current = Math.min(backoffRef.current * 2, MAX_BACKOFF_MS);
    clearTimer();
    // Don't keep retrying the API once the OS says the machine is offline; the
    // machine-offline effect owns that state and will re-probe on reconnect.
    if (machineOnlineRef.current) {
      timerRef.current = window.setTimeout(() => {
        void runProbe();
      }, backoffRef.current);
    }
  }, [probeOnce]);

  useEffect(() => {
    // Trust the OS/main-process signal for "no internet". When the machine is
    // offline there is no point probing the API - it can only fail and would
    // wrongly attribute the outage to our backend.
    if (!isMachineOnline) {
      clearTimer();
      abortRef.current?.abort();
      setIsChecking(false);
      failuresRef.current = 0;
      backoffRef.current = INITIAL_BACKOFF_MS;
      return;
    }

    failuresRef.current = 0;
    backoffRef.current = INITIAL_BACKOFF_MS;
    void runProbe();

    const handleFocus = () => {
      if (!document.hasFocus()) return;
      void runProbe();
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      window.removeEventListener("focus", handleFocus);
    };
  }, [isMachineOnline, runProbe]);

  useEffect(() => {
    return () => {
      clearTimer();
      abortRef.current?.abort();
    };
  }, []);

  const isConnected = isMachineOnline && isApiReachable;

  // Keep react-query's online manager in sync with real reachability so it
  // pauses/resumes queries appropriately.
  useEffect(() => {
    onlineManager.setOnline(isConnected);
  }, [isConnected]);

  const retry = useCallback(() => {
    trackEvent(CONNECTIVITY_EVENTS.RETRY_CLICKED, {
      isMachineOnline,
      isApiReachable,
    });
    failuresRef.current = 0;
    backoffRef.current = INITIAL_BACKOFF_MS;
    // Re-read the OS signal (it may have recovered) and probe the API again.
    refreshNetworkStatus();
    void runProbe();
  }, [isApiReachable, isMachineOnline, refreshNetworkStatus, runProbe]);

  // Instrumentation: this path used to be completely dark. Emit an event when
  // the full-screen overlay (machine offline) shows and clears, and when the
  // API transitions between reachable and unreachable while online.
  const prevMachineOnlineRef = useRef(isMachineOnline);
  useEffect(() => {
    if (prevMachineOnlineRef.current === isMachineOnline) return;
    prevMachineOnlineRef.current = isMachineOnline;
    trackEvent(
      isMachineOnline
        ? CONNECTIVITY_EVENTS.OVERLAY_CLEARED
        : CONNECTIVITY_EVENTS.OVERLAY_SHOWN,
      { reason: "machine_offline" }
    );
  }, [isMachineOnline]);

  const prevApiReachableRef = useRef(isApiReachable);
  useEffect(() => {
    if (prevApiReachableRef.current === isApiReachable) return;
    prevApiReachableRef.current = isApiReachable;
    trackEvent(
      isApiReachable
        ? CONNECTIVITY_EVENTS.API_RESTORED
        : CONNECTIVITY_EVENTS.API_UNREACHABLE,
      { isMachineOnline, consecutiveFailures: failuresRef.current }
    );
  }, [isApiReachable, isMachineOnline]);

  return { isConnected, isMachineOnline, isApiReachable, isChecking, retry };
}
