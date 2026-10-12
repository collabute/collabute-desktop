import { useEffect, useRef, useState } from "react";
import type { BrowserState, BrowserTabState } from "@shared/types/browser";
import { getBrowserApi } from "../lib/browser-api";

export const EMPTY_BROWSER_STATE: BrowserState = {
  tabs: [],
  activeTabId: null,
  agent: { active: false, tabId: null, action: null },
};

/**
 * A slice of the live browser state from main. Re-renders only when the
 * selected value changes (Object.is), so callers outside the pane can watch
 * one flag without re-rendering on every title or loading update.
 */
export function useBrowserStateSelector<T>(
  select: (state: BrowserState) => T,
  enabled = true
): T {
  const selectRef = useRef(select);
  selectRef.current = select;
  const [selected, setSelected] = useState<T>(() =>
    select(EMPTY_BROWSER_STATE)
  );

  useEffect(() => {
    const api = enabled ? getBrowserApi() : null;
    if (!api) {
      setSelected(selectRef.current(EMPTY_BROWSER_STATE));
      return;
    }
    let cancelled = false;
    let gotLiveState = false;
    const apply = (state: BrowserState) => {
      if (!cancelled) setSelected(selectRef.current(state));
    };

    const unsubscribe = api.onState((next) => {
      gotLiveState = true;
      apply(next);
    });
    void api
      .getState()
      .then((initial) => {
        // A pushed update is newer than the snapshot we asked for.
        if (!gotLiveState) apply(initial);
      })
      .catch(() => {
        // Keep the empty state; onState fills in once main is ready.
      });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [enabled]);

  return selected;
}

function identity(state: BrowserState): BrowserState {
  return state;
}

/** Live tabs and agent status from main. Empty when the bridge is missing. */
export function useBrowserState(): BrowserState {
  return useBrowserStateSelector(identity);
}

export function activeBrowserTab(state: BrowserState): BrowserTabState | null {
  return state.tabs.find((tab) => tab.tabId === state.activeTabId) ?? null;
}

/**
 * Runs `open` when the agent needs the pane on screen (a browser call arrived
 * while it was closed). Pass null to stop listening.
 */
export function useBrowserReveal(open: (() => void) | null): void {
  const openRef = useRef(open);
  openRef.current = open;
  const listening = open !== null;

  useEffect(() => {
    if (!listening) return;
    const api = getBrowserApi();
    if (!api) return;
    return api.onRevealRequest(() => openRef.current?.());
  }, [listening]);
}
