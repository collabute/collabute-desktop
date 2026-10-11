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
  {
    id: "2026.41-flow",
    version: "2026.41.0",
    title: "Flow, and a new look",
    description: "Dictation anywhere on your Mac, and every meeting followed to what it shipped.",
    railStyle: "numbered-features",
    eyebrow: "Key features",
    items: [
      {
        title: "Flow",
        description: "Double-tap ⌘, say it, and it’s typed where your cursor is.",
        image: "2026.41-flow-1.png",
      },
      {
        title: "Messy in, clean out",
        description: "You ramble. It reads like you wrote it.",
        image: "2026.41-flow-2.png",
      },
      {
        title: "The meeting trail",
        description: "Follow a decision to its ticket and the merged PR.",
        image: "2026.41-flow-3.png",
      },
      {
        title: "Night and Paper",
        description: "A new look, matching collabute.ai. Pick one in Settings.",
        image: "2026.41-flow-4.png",
      },
    ],
  },
];
