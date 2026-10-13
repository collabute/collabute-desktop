const FRESH_MS = 30_000;

export interface CachedHomeSessionMessages<T> {
  messages: T;
  fetchedAt: number;
}

const cache = new Map<string, CachedHomeSessionMessages<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

export const readFreshHomeSessionMessages = <T>(
  sessionId: string
): T | null => {
  const entry = cache.get(sessionId);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt > FRESH_MS) {
    cache.delete(sessionId);
    return null;
  }
  return entry.messages as T;
};

/** Drop a deleted chat so reopening can't show its messages. */
export const evictHomeSessionMessages = (sessionId: string): void => {
  cache.delete(sessionId);
  inflight.delete(sessionId);
};

export const prefetchHomeSessionMessages = <T>(
  sessionId: string,
  load: (sessionId: string) => Promise<T>
): void => {
  if (readFreshHomeSessionMessages(sessionId) || inflight.has(sessionId)) {
    return;
  }

  let request: Promise<T>;
  try {
    request = load(sessionId).then((messages) => {
      cache.set(sessionId, { messages, fetchedAt: Date.now() });
      return messages;
    });
  } catch (error) {
    request = Promise.reject(error);
  }

  inflight.set(sessionId, request);
  void request
    .catch(() => undefined)
    .finally(() => {
      inflight.delete(sessionId);
    });
};

export const takeHomeSessionMessages = async <T>(
  sessionId: string,
  load: (sessionId: string) => Promise<T>
): Promise<T> => {
  const fresh = readFreshHomeSessionMessages<T>(sessionId);
  if (fresh) {
    cache.delete(sessionId);
    return fresh;
  }

  const pending = inflight.get(sessionId);
  if (pending) {
    try {
      const messages = (await pending) as T;
      cache.delete(sessionId);
      return messages;
    } catch {
      cache.delete(sessionId);
    }
  }

  return load(sessionId);
};
