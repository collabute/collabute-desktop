/** Shared speaker color palette and utilities for transcript views */

const SPEAKER_COLORS = [
  "text-sky-400",
  "text-emerald-400",
  "text-violet-400",
  "text-rose-400",
  "text-cyan-400",
  "text-orange-400",
] as const;

/** Color for the current user ("You" / "me") */
const SELF_COLOR = "text-amber-400" as const;

type SpeakerColorClass = (typeof SPEAKER_COLORS)[number] | typeof SELF_COLOR;

/**
 * Factory for incrementally assigning distinct colors to speakers.
 * Ideal for live transcripts where speakers appear over time.
 * "You"/"me" (or `selfName`) always get SELF_COLOR; others get sequential palette colors.
 */
function createSpeakerColorMap(selfName?: string): {
  getColor: (speaker: string) => SpeakerColorClass;
} {
  const indexMap = new Map<string, number>();
  const selfKey = selfName?.toLowerCase();

  return {
    getColor(speaker: string): SpeakerColorClass {
      const key = speaker.toLowerCase();
      if (key === "you" || key === "me" || (selfKey && key === selfKey)) {
        return SELF_COLOR;
      }

      if (!indexMap.has(key)) {
        indexMap.set(key, indexMap.size);
      }
      return SPEAKER_COLORS[indexMap.get(key)! % SPEAKER_COLORS.length];
    },
  };
}

/**
 * Static color lookup for saved transcripts with pre-computed speaker indices.
 */
function getSpeakerColor(
  speakerLabel: string | null,
  speakerIndex: number,
): SpeakerColorClass {
  const label = (speakerLabel ?? "").toLowerCase();
  if (label === "you" || label === "me") return SELF_COLOR;
  return SPEAKER_COLORS[speakerIndex % SPEAKER_COLORS.length];
}

/**
 * Comprehensive speaker label formatter.
 * Handles: "me", "them-X", "speaker_X", numeric IDs, "unknown", malformed segment IDs.
 * Pass `selfName` to replace "You" with the user's actual display name.
 */
function formatSpeaker(
  speaker: string,
  source?: "system" | "microphone",
  selfName?: string,
  isOverlap?: boolean,
): string {
  const self = selfName ?? "You";
  if (
    source === "microphone" &&
    (speaker === "me" || speaker === "0" || speaker === "speaker_0")
  ) {
    return isOverlap ? `${self} (Overlap)` : self;
  }

  if (speaker === "me" || speaker === "0" || speaker === "speaker_0") {
    return self;
  }

  if (speaker.startsWith("them-")) {
    const num = parseInt(speaker.replace("them-", ""), 10);
    return `Speaker ${num + 1}`;
  }

  if (speaker.startsWith("speaker_")) {
    const num = parseInt(speaker.replace("speaker_", ""), 10);
    return num === 0 ? self : `Speaker ${num}`;
  }

  const numeric = parseInt(speaker, 10);
  if (!isNaN(numeric)) {
    return numeric === 0 ? self : `Speaker ${numeric}`;
  }

  if (speaker === "unknown") return isOverlap ? "Speaker (Overlap)" : "Speaker";

  // Malformed segment IDs like "29504994:34"
  if (speaker.includes(":") && /^\d+:\d+$/.test(speaker)) {
    return "Speaker";
  }

  const label = speaker || "Speaker";
  return isOverlap ? `${label} (Overlap)` : label;
}

export {
  SPEAKER_COLORS,
  SELF_COLOR,
  createSpeakerColorMap,
  getSpeakerColor,
  formatSpeaker,
};
export type { SpeakerColorClass };
