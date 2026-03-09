import { describe, expect, it } from "bun:test";
import {
  clearPersistedQueryCache,
  QUERY_CACHE_STORAGE_KEY,
} from "./cache-keys";

describe("cache key helpers", () => {
  it("removes only the persisted query cache key", () => {
    const removedKeys: string[] = [];
    const storage = {
      removeItem: (key: string) => {
        removedKeys.push(key);
      },
    };

    clearPersistedQueryCache(storage);

    expect(removedKeys).toEqual([QUERY_CACHE_STORAGE_KEY]);
  });
});
