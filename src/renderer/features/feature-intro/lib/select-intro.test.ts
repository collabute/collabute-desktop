import { describe, expect, it } from "bun:test";
import type { FeatureIntro } from "../catalog/schema";
import {
  introsForPlatform,
  seedSeenIntroIds,
  selectPendingFeatureIntro,
} from "./select-intro";
import { markIntrosSeen } from "./seen-intros";

class MemoryStorage {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

function intro(id: string): FeatureIntro {
  return {
    id,
    version: "2026.34.0",
    title: id,
    description: id,
    railStyle: "title-description",
    image: `${id}.png`,
  };
}

const catalog = [intro("a"), intro("b"), intro("c")];

describe("introsForPlatform", () => {
  const withMacOnly = [intro("a"), { ...intro("b"), macOnly: true }, intro("c")];

  it("keeps every intro on the Mac", () => {
    expect(introsForPlatform(withMacOnly, true).map((i) => i.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("never offers a Mac-only intro anywhere else", () => {
    const shown = introsForPlatform(withMacOnly, false);
    expect(shown.map((i) => i.id)).toEqual(["a", "c"]);
    // An older account that has seen nothing still can't reach it.
    expect(selectPendingFeatureIntro(shown, ["a", "c"])).toBeNull();
  });
});

describe("selectPendingFeatureIntro", () => {
  it("stays silent when seen state is unset", () => {
    expect(selectPendingFeatureIntro(catalog, null)).toBeNull();
  });

  it("seeds older intros and leaves the latest unseen", () => {
    expect(seedSeenIntroIds(catalog)).toEqual(["a", "b"]);
    expect(selectPendingFeatureIntro(catalog, seedSeenIntroIds(catalog))?.id).toBe(
      "c"
    );
  });

  it("seeds nothing when the catalog is empty", () => {
    expect(seedSeenIntroIds([])).toEqual([]);
  });

  it("returns the latest unseen intro", () => {
    expect(selectPendingFeatureIntro(catalog, ["a"])?.id).toBe("c");
  });

  it("returns null when every intro is seen", () => {
    expect(selectPendingFeatureIntro(catalog, ["a", "b", "c"])).toBeNull();
  });

  it("shows nothing to an account that saw the catalog at setup", () => {
    const seen = markIntrosSeen(
      new MemoryStorage(),
      "user-1",
      catalog.map((i) => i.id)
    );
    expect(selectPendingFeatureIntro(catalog, seen)).toBeNull();
  });
});
