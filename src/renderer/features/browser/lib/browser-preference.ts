import { useEffect, useSyncExternalStore } from "react";

let enabled = false;
let loadPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function apply(next: boolean): void {
  if (enabled === next) return;
  enabled = next;
  emit();
}

function load(): Promise<void> {
  if (!loadPromise) {
    loadPromise = window.collabute.ui
      .getPreferences()
      .then((preferences) => {
        apply(Boolean(preferences.browserAgentEnabled));
      })
      .catch(() => {
        // Off until preferences load; try again on the next mount.
        loadPromise = null;
      });
  }
  return loadPromise;
}

/** The "Browser agent (beta)" UI preference, shared across the app. */
export function useBrowserAgentEnabled(): boolean {
  useEffect(() => {
    void load();
  }, []);
  return useSyncExternalStore(subscribe, () => enabled);
}

export async function setBrowserAgentEnabled(next: boolean): Promise<boolean> {
  const previous = enabled;
  apply(next);
  try {
    const updated = await window.collabute.ui.setPreferences({
      browserAgentEnabled: next,
    });
    apply(updated.browserAgentEnabled);
    return enabled;
  } catch (error) {
    apply(previous);
    throw error;
  }
}
