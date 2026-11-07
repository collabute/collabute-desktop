import { describe, expect, it } from "bun:test";
import type { PersistedClient } from "@tanstack/react-query-persist-client";
import {
  createThrottledStoragePersister,
  flushPersisterOnPageHide,
} from "./throttled-storage-persister";

const KEY = "test-cache";

function createStorage() {
  const data = new Map<string, string>();
  const writes: string[] = [];
  return {
    data,
    writes,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      writes.push(value);
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
}

function createTimers() {
  const scheduled = new Map<number, { callback: () => void; ms: number }>();
  let nextId = 1;
  return {
    scheduled,
    setTimeout: (callback: () => void, ms: number) => {
      const id = nextId++;
      scheduled.set(id, { callback, ms });
      return id;
    },
    clearTimeout: (handle: unknown) => {
      scheduled.delete(handle as number);
    },
    runAll: () => {
      for (const [id, { callback }] of [...scheduled]) {
        scheduled.delete(id);
        callback();
      }
    },
  };
}

function client(tag: string): PersistedClient {
  return {
    timestamp: 1,
    buster: tag,
    clientState: { mutations: [], queries: [] },
  };
}

function setup() {
  const storage = createStorage();
  const timers = createTimers();
  const persister = createThrottledStoragePersister({
    storage,
    key: KEY,
    throttleMs: 5000,
    timers,
  });
  return { storage, timers, persister };
}

describe("createThrottledStoragePersister", () => {
  it("coalesces writes in a window into one write of the latest client", () => {
    const { storage, timers, persister } = setup();
    persister.persistClient(client("a"));
    persister.persistClient(client("b"));
    persister.persistClient(client("c"));

    expect(storage.writes).toEqual([]);
    expect(timers.scheduled.size).toBe(1);
    expect([...timers.scheduled.values()][0].ms).toBe(5000);

    timers.runAll();
    expect(storage.writes).toEqual([JSON.stringify(client("c"))]);

    // Next window starts a new timer.
    persister.persistClient(client("d"));
    expect(timers.scheduled.size).toBe(1);
    timers.runAll();
    expect(storage.writes.length).toBe(2);
  });

  it("flush writes the latest pending client immediately and cancels the timer", () => {
    const { storage, timers, persister } = setup();
    persister.persistClient(client("a"));
    persister.persistClient(client("b"));

    persister.flush();
    expect(storage.writes).toEqual([JSON.stringify(client("b"))]);
    expect(timers.scheduled.size).toBe(0);
  });

  it("flush with nothing pending does nothing", () => {
    const { storage, timers, persister } = setup();
    persister.flush();
    expect(storage.writes).toEqual([]);

    persister.persistClient(client("a"));
    timers.runAll();
    persister.flush();
    expect(storage.writes.length).toBe(1);
  });

  it("restore reads what was written (same format as the stock persister)", async () => {
    const { storage, persister } = setup();
    expect(await persister.restoreClient()).toBeUndefined();

    persister.persistClient(client("a"));
    persister.flush();
    expect(storage.data.get(KEY)).toBe(JSON.stringify(client("a")));
    expect(await persister.restoreClient()).toEqual(client("a"));
  });

  it("remove deletes the stored client and drops a pending write", () => {
    const { storage, timers, persister } = setup();
    persister.persistClient(client("a"));
    persister.flush();
    persister.persistClient(client("b"));

    persister.removeClient();
    expect(storage.data.has(KEY)).toBe(false);
    timers.runAll();
    persister.flush();
    expect(storage.data.has(KEY)).toBe(false);
  });

  it("swallows storage errors", () => {
    const timers = createTimers();
    const persister = createThrottledStoragePersister({
      storage: {
        getItem: () => null,
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
        removeItem: () => undefined,
      },
      key: KEY,
      timers,
    });
    persister.persistClient(client("a"));
    expect(() => persister.flush()).not.toThrow();
  });
});

describe("flushPersisterOnPageHide", () => {
  function createTarget() {
    const windowListeners = new Map<string, () => void>();
    const docListeners = new Map<string, () => void>();
    const doc = {
      visibilityState: "visible",
      addEventListener: (type: string, fn: () => void) =>
        docListeners.set(type, fn),
      removeEventListener: (type: string) => docListeners.delete(type),
    };
    const target = {
      document: doc,
      addEventListener: (type: string, fn: () => void) =>
        windowListeners.set(type, fn),
      removeEventListener: (type: string) => windowListeners.delete(type),
    };
    return { target, doc, windowListeners, docListeners };
  }

  it("flushes on pagehide, beforeunload and when the document becomes hidden", () => {
    const { target, doc, windowListeners, docListeners } = createTarget();
    let flushes = 0;
    const cleanup = flushPersisterOnPageHide(
      { flush: () => (flushes += 1) },
      target as unknown as Window
    );

    windowListeners.get("pagehide")?.();
    windowListeners.get("beforeunload")?.();
    expect(flushes).toBe(2);

    docListeners.get("visibilitychange")?.();
    expect(flushes).toBe(2); // still visible

    doc.visibilityState = "hidden";
    docListeners.get("visibilitychange")?.();
    expect(flushes).toBe(3);

    cleanup();
    expect(windowListeners.size).toBe(0);
    expect(docListeners.size).toBe(0);
  });
});
