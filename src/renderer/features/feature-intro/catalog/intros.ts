import type { FeatureIntro } from "./schema";

export const FEATURE_INTROS: FeatureIntro[] = [
  {
    id: "2026.34-routines",
    version: "2026.34.0",
    title: "Introducing Routines",
    description: "Recurring briefs from meetings, tasks, and your calendar.",
    railStyle: "numbered-features",
    eyebrow: "Key features",
    items: [
      {
        title: "Ready-made briefs",
        description: "Pre-meeting brief, 1:1 prep, weekly digest.",
        image: "2026.34-routines-1.png",
      },
      {
        title: "Keep running",
        description: "Repeats on the cadence next to the routine.",
        image: "2026.34-routines-2.png",
      },
      {
        title: "Yours",
        description: "Saved routines land in Inbox when they run.",
        image: "2026.34-routines-3.png",
      },
    ],
  },
];
