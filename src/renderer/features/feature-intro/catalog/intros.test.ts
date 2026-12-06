import { describe, expect, it } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { LAUNCH_HYPE_WORDS, copyProblems, wordCount } from "@shared/copy/rules";
import { readCapture } from "../../../../../scripts/feature-intro/provenance";
import { FEATURE_INTROS } from "./intros";
import { validateFeatureIntro } from "./schema";

/**
 * The feature-intro rules that used to live only in the feature-intro skill.
 * Break one and the release PR fails here instead of in review.
 */
const ASSETS = path.resolve(import.meta.dir, "../../../assets/feature-intros");
const UNSTAMPED_INTROS = new Set([
  "2026.34-routines",
  "2026.41-flow",
  "2026.42-steer-agent",
  "2026.43-calendars",
  "2027.18-obvee",
  "2027.19-live-meetings",
  "2027.20-tour",
]);

describe.each(FEATURE_INTROS.map((intro) => [intro.id, intro] as const))(
  "feature intro %s",
  (_id, intro) => {
    it("matches the schema", () => {
      expect(validateFeatureIntro(intro)).toEqual([]);
    });

    it("has an id that starts with its version (2026.34-name for 2026.34.0)", () => {
      const [year, release] = intro.version.split(".");
      expect(intro.id).toMatch(new RegExp(`^${year}\\.${release}-[a-z0-9-]+$`));
    });

    it("points only at image files that exist", () => {
      const images = [
        intro.image,
        ...(intro.items ?? []).map((item) => item.image),
      ].filter((image): image is string => Boolean(image));
      for (const image of images) {
        expect(image).not.toContain("/");
        expect(existsSync(path.join(ASSETS, image))).toBe(true);
      }
    });

    it("uses captures of the real UI made by generate:feature-intro-image", () => {
      // Intros shipped before the capture stamp existed.
      if (UNSTAMPED_INTROS.has(intro.id)) return;
      const images = [
        intro.image,
        ...(intro.items ?? []).map((item) => item.image),
      ].filter((image): image is string => Boolean(image));
      for (const image of images) {
        const file = path.join(ASSETS, image);
        if (!existsSync(file)) continue; // reported by the test above
        expect(readCapture(readFileSync(file))?.id).toBe(intro.id);
      }
    });

    it("has 3 or 4 items when it uses numbered-features", () => {
      if (intro.railStyle !== "numbered-features") return;
      expect(intro.items?.length).toBeGreaterThanOrEqual(3);
      expect(intro.items?.length).toBeLessThanOrEqual(4);
    });

    it("keeps the copy short and plain", () => {
      expect(wordCount(intro.title)).toBeGreaterThanOrEqual(2);
      expect(wordCount(intro.title)).toBeLessThanOrEqual(5);
      // One sentence: ends in a period, no second sentence inside.
      expect(intro.description).toMatch(/\.$/);
      expect(intro.description.slice(0, -1)).not.toMatch(/[.!?]\s/);
      if (intro.eyebrow !== undefined)
        expect(intro.eyebrow).toBe("Key features");
      for (const item of intro.items ?? []) {
        expect(wordCount(item.title)).toBeLessThanOrEqual(5);
        expect(copyProblems(item.title, LAUNCH_HYPE_WORDS)).toEqual([]);
        expect(copyProblems(item.description, LAUNCH_HYPE_WORDS)).toEqual([]);
      }
      expect(copyProblems(intro.title, LAUNCH_HYPE_WORDS)).toEqual([]);
      expect(copyProblems(intro.description, LAUNCH_HYPE_WORDS)).toEqual([]);
    });
  }
);

describe("feature intro catalog", () => {
  it("has unique ids", () => {
    const ids = FEATURE_INTROS.map((intro) => intro.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
