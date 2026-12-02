/** The poster window's two IPC calls; kept apart so its preload doesn't bundle the whole IPC table. */
export const YEAR_IN_REVIEW_POSTER_CHANNELS = {
  /** The poster to draw (only for the window main opened for it). */
  spec: "year-in-review:poster-spec",
  /** Fonts and images are in; main captures the page. */
  ready: "year-in-review:poster-ready",
} as const;
