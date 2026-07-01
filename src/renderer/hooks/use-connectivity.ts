import { useCallback, useEffect, useRef, useState } from "react";
import { onlineManager } from "@tanstack/react-query";
import { getApiUrl } from "@renderer/lib/api";
import { useNetworkStatus } from "./use-network-status";

const PROBE_TIMEOUT_MS = 3000;
const INITIAL_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30_000;
const ONLINE_HEARTBEAT_MS = 60_000;

type ConnectivityState = {
  isConnected: boolean;
  isChecking: boolean;
};

export function useConnectivity(): ConnectivityState {
  const { isOnline } = useNetworkStatus();
  const [isConnected, setIsConnected] = useState(isOnline);
  const [isChecking, setIsChecking] = useState(false);
  const backoffRef = useRef(INITIAL_BACKOFF_MS);
  const timerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const setConnected = useCallback((next: boolean) => {
    setIsConnected((current) => {
      if (current === next) return current;
      onlineManager.setOnline(next);
      return next;
    });
  }, []);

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
      backoffRef.current = INITIAL_BACKOFF_MS;
      setConnected(true);
      if (isOnline) {
        clearTimer();
        timerRef.current = window.setTimeout(() => {
          void runProbe();
        }, ONLINE_HEARTBEAT_MS);
      }
      return;
    }

    setConnected(false);
    backoffRef.current = Math.min(backoffRef.current * 2, MAX_BACKOFF_MS);
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      void runProbe();
    }, backoffRef.current);
  }, [isOnline, probeOnce, setConnected]);

  useEffect(() => {
    if (!isOnline) {
      setConnected(false);
      backoffRef.current = INITIAL_BACKOFF_MS;
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        void runProbe();
      }, backoffRef.current);
      return;
    }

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
  }, [isOnline, runProbe, setConnected]);

  useEffect(() => {
    return () => {
      clearTimer();
      abortRef.current?.abort();
    };
  }, []);

  return { isConnected, isChecking };
}
