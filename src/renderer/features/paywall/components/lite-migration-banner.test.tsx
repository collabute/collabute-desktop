import { describe, expect, it } from "bun:test";
import { normalizePersonalEntitlement } from "@shared/lib/billing";
import {
  getLiteMigrationDismissedKey,
  LITE_MIGRATION_DISMISSED_KEY,
  readDismissedLiteMigrationAt,
  shouldShowLiteMigrationBanner,
  writeDismissedLiteMigrationAt,
} from "./lite-migration-banner";

function createMemoryStorage(): Pick<Storage, "getItem" | "setItem"> {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

describe("LiteMigrationBanner helpers", () => {
  const migratedAt = "2026-12-10T18:00:00.000Z";
  const migratedFree = normalizePersonalEntitlement({
    tier: "free",
    liteMigratedAt: migratedAt,
  });

  it("shows when on Free with liteMigratedAt and not yet dismissed", () => {
    expect(shouldShowLiteMigrationBanner(migratedFree, null)).toBe(true);
  });

  it("hides when dismissed for the same liteMigratedAt timestamp", () => {
    expect(shouldShowLiteMigrationBanner(migratedFree, migratedAt)).toBe(false);
  });

  it("shows again if a newer liteMigratedAt timestamp is present", () => {
    expect(
      shouldShowLiteMigrationBanner(migratedFree, "2026-11-01T00:00:00.000Z")
    ).toBe(true);
  });

  it("hides when user is on Pro, Enterprise, or Free without liteMigratedAt", () => {
    const regularFree = normalizePersonalEntitlement({ tier: "free" });
    const proWithOldTimestamp = normalizePersonalEntitlement({
      tier: "pro",
      liteMigratedAt: migratedAt,
    });
    const enterprise = normalizePersonalEntitlement({ tier: "enterprise" });

    expect(shouldShowLiteMigrationBanner(regularFree, null)).toBe(false);
    expect(shouldShowLiteMigrationBanner(proWithOldTimestamp, null)).toBe(
      false
    );
    expect(shouldShowLiteMigrationBanner(enterprise, null)).toBe(false);
    expect(shouldShowLiteMigrationBanner(null, null)).toBe(false);
  });

  it("persists and reads dismissal timestamps scoped per user ID", () => {
    const storage = createMemoryStorage();
    expect(getLiteMigrationDismissedKey()).toBe(LITE_MIGRATION_DISMISSED_KEY);
    expect(getLiteMigrationDismissedKey("user-1")).toBe(
      `${LITE_MIGRATION_DISMISSED_KEY}:user-1`
    );

    expect(readDismissedLiteMigrationAt("user-1", storage)).toBeNull();
    expect(readDismissedLiteMigrationAt("user-2", storage)).toBeNull();

    writeDismissedLiteMigrationAt(migratedAt, "user-1", storage);
    expect(
      storage.getItem(`${LITE_MIGRATION_DISMISSED_KEY}:user-1`)
    ).toBe(migratedAt);
    expect(readDismissedLiteMigrationAt("user-1", storage)).toBe(migratedAt);
    // Dismissing for user-1 does not suppress the banner for user-2.
    expect(readDismissedLiteMigrationAt("user-2", storage)).toBeNull();
    expect(
      shouldShowLiteMigrationBanner(
        migratedFree,
        readDismissedLiteMigrationAt("user-2", storage)
      )
    ).toBe(true);

    // Fallback without userId uses the unscoped key.
    writeDismissedLiteMigrationAt(migratedAt, null, storage);
    expect(storage.getItem(LITE_MIGRATION_DISMISSED_KEY)).toBe(migratedAt);
    expect(readDismissedLiteMigrationAt(null, storage)).toBe(migratedAt);
  });
});
