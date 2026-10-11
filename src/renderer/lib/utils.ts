import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Teach tailwind-merge our custom utilities so they aren't mistaken for text
// colours and dropped (e.g. "text-eyebrow" next to "text-lavender").
const twMerge = extendTailwindMerge<"text-style">({
  extend: {
    classGroups: {
      "text-style": [
        "text-eyebrow",
        "text-label",
        "text-body",
        "text-heading",
        "text-title",
      ],
      "text-color": [{ text: ["lavender"] }],
      // The type scale in index.css (--text-micro … --text-small).
      "font-size": [{ text: ["micro", "caption", "meta", "small"] }],
      "font-family": ["font-display"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
