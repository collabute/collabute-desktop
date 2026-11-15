import { describe, expect, it } from "bun:test";
import {
  getFeatureIntroSeenStorageKey,
  markIntroSeen,
  markIntrosSeen,
  readSeenIntroIds,
  writeSeenIntroIds,
} from "./seen-intros";

class MemoryStorage {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

describe("seen intro persistence", () => {
  it("returns null before anything is written", () => {
    expect(readSeenIntroIds(new MemoryStorage(), "user-1")).toBeNull();
  });

  it("scopes keys by user", () => {
    expect(getFeatureIntroSeenStorageKey("user-1")).toBe(
      "collabute:feature-intro:seen:user-1"
    );
  });

  it("persists dismiss and is idempotent", () => {
    const storage = new MemoryStorage();
    writeSeenIntroIds(storage, "user-1", ["a"]);
    expect(markIntroSeen(storage, "user-1", "b")).toEqual(["a", "b"]);
    expect(markIntroSeen(storage, "user-1", "b")).toEqual(["a", "b"]);
    expect(readSeenIntroIds(storage, "user-1")).toEqual(["a", "b"]);
  });

  it("marks many intros seen at once, keeping earlier ones", () => {
    const storage = new MemoryStorage();
    writeSeenIntroIds(storage, "user-1", ["a"]);
    expect(markIntrosSeen(storage, "user-1", ["a", "b", "c", "c"])).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(readSeenIntroIds(storage, "user-1")).toEqual(["a", "b", "c"]);
  });

  it("marks intros seen before anything was stored", () => {
    const storage = new MemoryStorage();
    expect(markIntrosSeen(storage, "user-1", ["a", "b"])).toEqual(["a", "b"]);
  });

  it("treats corrupt storage as empty seen list", () => {
    const storage = new MemoryStorage();
    storage.setItem(getFeatureIntroSeenStorageKey("user-1"), "{");
    expect(readSeenIntroIds(storage, "user-1")).toEqual([]);
  });
});
