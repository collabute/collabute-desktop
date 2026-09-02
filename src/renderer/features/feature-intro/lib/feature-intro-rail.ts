import type { FeatureIntro } from "../catalog/schema";

export function getFeatureIntroSlideCount(intro: FeatureIntro): number {
  if (intro.railStyle === "numbered-features") {
    return intro.items?.length ?? 0;
  }
  return intro.image ? 1 : 0;
}

export function getFeatureIntroSlideImage(
  intro: FeatureIntro,
  slideIndex: number
): string | undefined {
  if (intro.railStyle === "numbered-features") {
    return intro.items?.[slideIndex]?.image;
  }
  return intro.image;
}

export function clampFeatureIntroSlide(
  intro: FeatureIntro,
  slideIndex: number
): number {
  const last = Math.max(getFeatureIntroSlideCount(intro) - 1, 0);
  return Math.min(Math.max(slideIndex, 0), last);
}
