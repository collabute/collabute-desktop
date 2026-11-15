export interface FeatureIntroStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function getFeatureIntroSeenStorageKey(userId: string): string {
  return `collabute:feature-intro:seen:${userId}`;
}

export function readSeenIntroIds(
  storage: FeatureIntroStorage,
  userId: string
): string[] | null {
  const raw = storage.getItem(getFeatureIntroSeenStorageKey(userId));
  if (raw === null) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

export function writeSeenIntroIds(
  storage: FeatureIntroStorage,
  userId: string,
  ids: string[]
): void {
  storage.setItem(getFeatureIntroSeenStorageKey(userId), JSON.stringify(ids));
}

export function markIntroSeen(
  storage: FeatureIntroStorage,
  userId: string,
  introId: string
): string[] {
  return markIntrosSeen(storage, userId, [introId]);
}

/** New accounts start with every current intro seen. */
export function markIntrosSeen(
  storage: FeatureIntroStorage,
  userId: string,
  introIds: string[]
): string[] {
  const current = readSeenIntroIds(storage, userId) ?? [];
  const unseen = introIds.filter((id) => !current.includes(id));
  if (unseen.length === 0) return current;
  const next = [...current, ...new Set(unseen)];
  writeSeenIntroIds(storage, userId, next);
  return next;
}
