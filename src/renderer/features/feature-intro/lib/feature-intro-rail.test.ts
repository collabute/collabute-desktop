import { describe, expect, it } from "bun:test";
import type { FeatureIntro } from "../catalog/schema";
import {
  clampFeatureIntroSlide,
  getFeatureIntroSlideCount,
  getFeatureIntroSlideImage,
} from "./feature-intro-rail";

const numbered: FeatureIntro = {
  id: "n",
  version: "1",
  title: "N",
  description: "N",
  railStyle: "numbered-features",
  items: [
    { title: "One", description: "a", image: "one.png" },
    { title: "Two", description: "b", image: "two.png" },
  ],
};

const titled: FeatureIntro = {
  id: "t",
  version: "1",
  title: "T",
  description: "T",
  railStyle: "title-description",
  image: "single.png",
};

describe("feature intro rail props", () => {
  it("uses one slide per numbered item", () => {
    expect(getFeatureIntroSlideCount(numbered)).toBe(2);
    expect(getFeatureIntroSlideImage(numbered, 1)).toBe("two.png");
  });

  it("uses a single image for title-description", () => {
    expect(getFeatureIntroSlideCount(titled)).toBe(1);
    expect(getFeatureIntroSlideImage(titled, 0)).toBe("single.png");
  });

  it("clamps slide indexes", () => {
    expect(clampFeatureIntroSlide(numbered, -1)).toBe(0);
    expect(clampFeatureIntroSlide(numbered, 9)).toBe(1);
  });
});
