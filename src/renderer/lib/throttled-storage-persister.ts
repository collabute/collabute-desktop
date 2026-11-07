import type {
  PersistedClient,
  Persister,
} from "@tanstack/react-query-persist-client";

type SyncStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

type Timers = {
  setTimeout: (callback: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
};

export type ThrottledStoragePersister = Persister & {
  /** Write the pending client now (no-op when nothing is pending). */
  flush: () => void;
};

export const DEFAULT_PERSIST_THROTTLE_MS = 5000;

/**
 * localStorage persister for React Query whose writes are trailing-throttled:
 * at most one write per `throttleMs`, always with the latest client. Uses the
 * same key and format (`JSON.stringify(PersistedClient)`) as
 * `createSyncStoragePersister`, so existing caches restore unchanged.
 *
 * Call `flush()` before the page goes away (see `flushPersisterOnPageHide`)
 * so the last pending write isn't lost.
 */
export function createThrottledStoragePersister({
  storage,
  key,
  throttleMs = DEFAULT_PERSIST_THROTTLE_MS,
  timers = {
    setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
    clearTimeout: (handle) =>
      globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
  },
}: {
  storage: SyncStorage;
  key: string;
  throttleMs?: number;
  timers?: Timers;
}): ThrottledStoragePersister {
  let pending: PersistedClient | null = null;
  let timer: unknown = null;

  const clearTimer = () => {
    if (timer !== null) {
      timers.clearTimeout(timer);
      timer = null;
    }
  };

  const flush = () => {
    clearTimer();
    if (pending === null) return;
    const client = pending;
    pending = null;
    try {
      storage.setItem(key, JSON.stringify(client));
    } catch {
      // Same as the stock persister without `retry`: a failed write (e.g.
      // quota exceeded) is dropped.
    }
  };

  return {
    persistClient: (client) => {
      pending = client;
      if (timer === null) {
        timer = timers.setTimeout(flush, throttleMs);
      }
    },
    restoreClient: () => {
      const cacheString = storage.getItem(key);
      if (!cacheString) return undefined;
      return JSON.parse(cacheString) as PersistedClient;
    },
    removeClient: () => {
      // Drop a pending write so it can't bring the removed cache back.
      clearTimer();
      pending = null;
      storage.removeItem(key);
    },
    flush,
  };
}

/**
 * Flush pending writes when the page is hidden or unloading.
 * Returns a cleanup function.
 */
export function flushPersisterOnPageHide(
  persister: Pick<ThrottledStoragePersister, "flush">,
  target: Window = window
): () => void {
  const doc = target.document;
  const flush = () => persister.flush();
  const onVisibilityChange = () => {
    if (doc.visibilityState === "hidden") flush();
  };
  target.addEventListener("pagehide", flush);
  target.addEventListener("beforeunload", flush);
  doc.addEventListener("visibilitychange", onVisibilityChange);
  return () => {
    target.removeEventListener("pagehide", flush);
    target.removeEventListener("beforeunload", flush);
    doc.removeEventListener("visibilitychange", onVisibilityChange);
  };
}
