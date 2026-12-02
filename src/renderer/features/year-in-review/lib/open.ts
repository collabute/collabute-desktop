/** Where the story was opened from, for analytics. */
export type YearInReviewSource = "home_banner" | "settings";

type Listener = (source: YearInReviewSource) => void;

const listeners = new Set<Listener>();

/** Opens the full-window story over whatever the user is looking at; closing it returns there. */
export function openYearInReview(source: YearInReviewSource): void {
  for (const listener of listeners) listener(source);
}

export function onOpenYearInReview(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const BANNER_DISMISSED_KEY = "collabute.yearInReview2026.bannerDismissed";
/** Dev builds only: `localStorage.setItem("collabute.yearInReview.sample", "1")` plays the mockup's numbers. */
const SAMPLE_KEY = "collabute.yearInReview.sample";

export function bannerDismissed(): boolean {
  try {
    return localStorage.getItem(BANNER_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function dismissBanner(): void {
  try {
    localStorage.setItem(BANNER_DISMISSED_KEY, "1");
  } catch {
    // Shows again next launch; harmless.
  }
}

/** Sample data is asked for only in a dev build; the main process also refuses it when packaged. */
export function wantsSampleData(): boolean {
  if (!import.meta.env.DEV) return false;
  try {
    return localStorage.getItem(SAMPLE_KEY) === "1";
  } catch {
    return false;
  }
}
