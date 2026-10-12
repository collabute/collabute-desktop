import { t } from "@renderer/lib/i18n";
import {
  SparklesIcon,
  Target01Icon,
  BubbleChatQuestionIcon,
  SentIcon,
  NoteIcon,
  CheckmarkCircle01Icon,
  Calendar01Icon,
  Clock01Icon,
} from "@hugeicons/core-free-icons";
import type { DetectedActionIntent, DetectedActionKind } from "@shared/types";

type IconType = typeof SparklesIcon;

export interface ActionTone {
  /** bg class for the timeline dot. */
  dot: string;
  /** border tint for a detected card. */
  border: string;
  /** text color for tags/labels. */
  text: string;
  /** icon-chip background. */
  chipBg: string;
}

// Stock Tailwind palette per intent until dedicated intent tokens exist.
export const INTENT_TONE: Record<DetectedActionIntent, ActionTone> = {
  COMMITMENT: {
    dot: "bg-[var(--tone-mint)]",
    border: "border-[color-mix(in_srgb,var(--tone-mint)_40%,transparent)]",
    text: "text-[var(--tone-mint)]",
    chipBg:
      "bg-[color-mix(in_srgb,var(--tone-mint)_12%,transparent)] text-[var(--tone-mint)]",
  },
  DECISION: {
    dot: "bg-[var(--tone-lavender)]",
    border: "border-[color-mix(in_srgb,var(--tone-lavender)_40%,transparent)]",
    text: "text-[var(--tone-lavender)]",
    chipBg:
      "bg-[color-mix(in_srgb,var(--tone-lavender)_12%,transparent)] text-[var(--tone-lavender)]",
  },
  OPEN_QUESTION: {
    dot: "bg-[var(--tone-sand)]",
    border: "border-[color-mix(in_srgb,var(--tone-sand)_40%,transparent)]",
    text: "text-[var(--tone-sand)]",
    chipBg:
      "bg-[color-mix(in_srgb,var(--tone-sand)_12%,transparent)] text-[var(--tone-sand)]",
  },
  FOLLOW_UP: {
    dot: "bg-[var(--tone-rose)]",
    border: "border-[color-mix(in_srgb,var(--tone-rose)_40%,transparent)]",
    text: "text-[var(--tone-rose)]",
    chipBg:
      "bg-[color-mix(in_srgb,var(--tone-rose)_12%,transparent)] text-[var(--tone-rose)]",
  },
  REFERENCE: {
    dot: "bg-muted-foreground",
    border: "border-border",
    text: "text-muted-foreground",
    chipBg: "bg-muted text-muted-foreground",
  },
  SCHEDULE: {
    dot: "bg-[var(--tone-sky)]",
    border: "border-[color-mix(in_srgb,var(--tone-sky)_40%,transparent)]",
    text: "text-[var(--tone-sky)]",
    chipBg:
      "bg-[color-mix(in_srgb,var(--tone-sky)_12%,transparent)] text-[var(--tone-sky)]",
  },
};

export interface KindDisplay {
  label: string;
  icon: IconType;
  /** approve-button border/bg/text. */
  buttonClass: string;
  verb: string;
  /** routes to AI chat rather than a direct dispatch. */
  isChat?: boolean;
}

export const INTENT_LABEL: Record<DetectedActionIntent, string> = {
  COMMITMENT: t("Commitment"),
  DECISION: t("Decision"),
  OPEN_QUESTION: t("Open question"),
  FOLLOW_UP: t("Follow-up"),
  REFERENCE: t("Reference"),
  SCHEDULE: t("Routine"),
};

export const INTENT_ICON: Record<DetectedActionIntent, IconType> = {
  COMMITMENT: CheckmarkCircle01Icon,
  DECISION: Target01Icon,
  OPEN_QUESTION: BubbleChatQuestionIcon,
  FOLLOW_UP: SentIcon,
  REFERENCE: NoteIcon,
  SCHEDULE: Calendar01Icon,
};

export const KIND_DISPLAY: Record<DetectedActionKind, KindDisplay> = {
  CREATE_TASK: {
    label: t("Create task"),
    icon: CheckmarkCircle01Icon,
    buttonClass:
      "border-[color-mix(in_srgb,var(--tone-mint)_35%,transparent)] bg-[color-mix(in_srgb,var(--tone-mint)_12%,transparent)] text-[var(--tone-mint)] hover:bg-[color-mix(in_srgb,var(--tone-mint)_20%,transparent)]",
    verb: t("Create"),
  },
  LOG_DECISION: {
    label: t("Log decision"),
    icon: Target01Icon,
    buttonClass:
      "border-[color-mix(in_srgb,var(--tone-lavender)_35%,transparent)] bg-[color-mix(in_srgb,var(--tone-lavender)_12%,transparent)] text-[var(--tone-lavender)] hover:bg-[color-mix(in_srgb,var(--tone-lavender)_20%,transparent)]",
    verb: t("Log"),
  },
  ASK_AI: {
    label: t("Ask AI"),
    icon: BubbleChatQuestionIcon,
    buttonClass: "border-border/80 bg-muted/40 text-foreground hover:bg-muted",
    verb: t("Open in chat"),
    isChat: true,
  },
  SEND_MESSAGE: {
    label: t("Send message"),
    icon: SentIcon,
    buttonClass:
      "border-[color-mix(in_srgb,var(--tone-rose)_35%,transparent)] bg-[color-mix(in_srgb,var(--tone-rose)_12%,transparent)] text-[var(--tone-rose)] hover:bg-[color-mix(in_srgb,var(--tone-rose)_20%,transparent)]",
    verb: t("Send"),
  },
  SAVE_NOTE: {
    label: t("Save as note"),
    icon: NoteIcon,
    buttonClass:
      "border-[color-mix(in_srgb,var(--tone-mint)_35%,transparent)] bg-[color-mix(in_srgb,var(--tone-mint)_12%,transparent)] text-[var(--tone-mint)] hover:bg-[color-mix(in_srgb,var(--tone-mint)_20%,transparent)]",
    verb: t("Save"),
  },
  CREATE_CALENDAR_EVENT: {
    label: t("Create calendar event"),
    icon: Calendar01Icon,
    buttonClass:
      "border-[color-mix(in_srgb,var(--tone-sky)_35%,transparent)] bg-[color-mix(in_srgb,var(--tone-sky)_12%,transparent)] text-[var(--tone-sky)] hover:bg-[color-mix(in_srgb,var(--tone-sky)_20%,transparent)]",
    verb: t("Schedule"),
  },
  CREATE_SCHEDULE: {
    label: t("Start routine"),
    icon: Clock01Icon,
    buttonClass:
      "border-[color-mix(in_srgb,var(--tone-sky)_35%,transparent)] bg-[color-mix(in_srgb,var(--tone-sky)_12%,transparent)] text-[var(--tone-sky)] hover:bg-[color-mix(in_srgb,var(--tone-sky)_20%,transparent)]",
    verb: t("Start"),
  },
};
