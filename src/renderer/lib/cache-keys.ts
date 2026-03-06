export const QUERY_CACHE_STORAGE_KEY = "collabute-query-cache";

export function clearPersistedQueryCache(
  storage: Pick<Storage, "removeItem"> = localStorage
): void {
  storage.removeItem(QUERY_CACHE_STORAGE_KEY);
}
