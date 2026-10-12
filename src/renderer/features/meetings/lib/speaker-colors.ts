import { t } from "@renderer/lib/i18n";

/** Shared speaker color palette and utilities for transcript views */

// Brand-tuned speaker tones; each token has a dark and a light value in index.css.
const SPEAKER_IDENTIFIER_COLORS = [
  { text: "text-[var(--speaker-1)]", dot: "bg-[var(--speaker-1)]" },
  { text: "text-[var(--speaker-2)]", dot: "bg-[var(--speaker-2)]" },
  { text: "text-[var(--speaker-3)]", dot: "bg-[var(--speaker-3)]" },
  { text: "text-[var(--speaker-4)]", dot: "bg-[var(--speaker-4)]" },
  { text: "text-[var(--speaker-5)]", dot: "bg-[var(--speaker-5)]" },
  { text: "text-[var(--speaker-6)]", dot: "bg-[var(--speaker-6)]" },
  { text: "text-[var(--speaker-7)]", dot: "bg-[var(--speaker-7)]" },
  { text: "text-[var(--speaker-8)]", dot: "bg-[var(--speaker-8)]" },
] as const;

const SPEAKER_COLORS = SPEAKER_IDENTIFIER_COLORS.map((entry) => entry.text);

/** Color for the current user ("You" / "me") */
const SELF_IDENTIFIER = {
  text: "text-[var(--speaker-self)]",
  dot: "bg-[var(--speaker-self)]",
} as const;

const SELF_COLOR = SELF_IDENTIFIER.text;

type SpeakerColorClass =
  | (typeof SPEAKER_IDENTIFIER_COLORS)[number]["text"]
  | typeof SELF_COLOR;

const SPEAKER_DOT_BY_TEXT: Record<SpeakerColorClass, string> = {
  [SELF_IDENTIFIER.text]: SELF_IDENTIFIER.dot,
  ...(Object.fromEntries(
    SPEAKER_IDENTIFIER_COLORS.map((entry) => [entry.text, entry.dot])
  ) as Record<(typeof SPEAKER_IDENTIFIER_COLORS)[number]["text"], string>),
};

const DEFAULT_SPEAKER_DOT = SPEAKER_IDENTIFIER_COLORS[0].dot;

/**
 * Maps a speaker text color class to its dot background class.
 * Uses explicit literals so Tailwind includes every bg-* utility.
 */
function speakerColorToDotClass(colorClass: SpeakerColorClass): string {
  return SPEAKER_DOT_BY_TEXT[colorClass] ?? DEFAULT_SPEAKER_DOT;
}

/** "you"/"me", or the translated "You" label (already lowercased). */
function isSelfLabel(label: string): boolean {
  return label === "you" || label === "me" || label === t("You").toLowerCase();
}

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
      if (isSelfLabel(key) || (selfKey && key === selfKey)) {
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
  speakerIndex: number
): SpeakerColorClass {
  const label = (speakerLabel ?? "").toLowerCase();
  if (isSelfLabel(label)) return SELF_COLOR;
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
  selfName?: string
): string {
  // MEETING_ROOM mode may emit `speaker: "room"` — collapse to empty so grouping
  // code merges all consecutive segments into a single unlabeled block.
  if (speaker === "room") return "";

  if (speaker.startsWith("them-")) {
    const num = parseInt(speaker.replace("them-", ""), 10);
    return Number.isNaN(num)
      ? t("Speaker")
      : t("Speaker {number}", { number: num + 1 });
  }

  const self = selfName ?? t("You");
  if (source === "microphone") return self;

  if (speaker === "me" || speaker === "0" || speaker === "speaker_0") {
    return self;
  }

  if (speaker.startsWith("speaker_")) {
    const num = parseInt(speaker.replace("speaker_", ""), 10);
    return num === 0 ? self : t("Speaker {number}", { number: num });
  }

  const numeric = parseInt(speaker, 10);
  if (!isNaN(numeric)) {
    return numeric === 0 ? self : t("Speaker {number}", { number: numeric });
  }

  if (speaker === "unknown") return t("Speaker");

  // Malformed segment IDs like "29504994:34"
  if (speaker.includes(":") && /^\d+:\d+$/.test(speaker)) {
    return t("Speaker");
  }

  return speaker || t("Speaker");
}

export {
  SPEAKER_COLORS,
  SELF_COLOR,
  createSpeakerColorMap,
  getSpeakerColor,
  formatSpeaker,
  speakerColorToDotClass,
};
export type { SpeakerColorClass };
