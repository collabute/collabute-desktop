import type { FeatureIntro } from "../catalog/schema";

export function seedSeenIntroIds(catalog: FeatureIntro[]): string[] {
  if (catalog.length === 0) return [];
  return catalog.slice(0, -1).map((intro) => intro.id);
}

export function selectPendingFeatureIntro(
  catalog: FeatureIntro[],
  seenIds: string[] | null
): FeatureIntro | null {
  if (seenIds === null) return null;
  const seen = new Set(seenIds);
  const pending = catalog.filter((intro) => !seen.has(intro.id));
  return pending[pending.length - 1] ?? null;
}
