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
import type {
  DetectedActionIntent,
  DetectedActionKind,
} from "@shared/types";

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
    dot: "bg-emerald-400",
    border: "border-emerald-500/40",
    text: "text-emerald-400",
    chipBg: "bg-emerald-500/10 text-emerald-400",
  },
  DECISION: {
    dot: "bg-blue-400",
    border: "border-blue-500/40",
    text: "text-blue-400",
    chipBg: "bg-blue-500/10 text-blue-400",
  },
  OPEN_QUESTION: {
    dot: "bg-amber-400",
    border: "border-amber-500/40",
    text: "text-amber-400",
    chipBg: "bg-amber-500/10 text-amber-400",
  },
  FOLLOW_UP: {
    dot: "bg-violet-400",
    border: "border-violet-500/40",
    text: "text-violet-400",
    chipBg: "bg-violet-500/10 text-violet-400",
  },
  REFERENCE: {
    dot: "bg-slate-400",
    border: "border-slate-500/40",
    text: "text-slate-400",
    chipBg: "bg-slate-500/10 text-slate-400",
  },
  SCHEDULE: {
    dot: "bg-cyan-400",
    border: "border-cyan-500/40",
    text: "text-cyan-400",
    chipBg: "bg-cyan-500/10 text-cyan-400",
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
  COMMITMENT: "Commitment",
  DECISION: "Decision",
  OPEN_QUESTION: "Open question",
  FOLLOW_UP: "Follow-up",
  REFERENCE: "Reference",
  SCHEDULE: "Routine",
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
    label: "Create task",
    icon: CheckmarkCircle01Icon,
    buttonClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20",
    verb: "Create",
  },
  LOG_DECISION: {
    label: "Log decision",
    icon: Target01Icon,
    buttonClass:
      "border-blue-500/30 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20",
    verb: "Log",
  },
  ASK_AI: {
    label: "Ask AI",
    icon: BubbleChatQuestionIcon,
    buttonClass: "border-border/80 bg-muted/40 text-foreground hover:bg-muted",
    verb: "Open in chat",
    isChat: true,
  },
  SEND_MESSAGE: {
    label: "Send message",
    icon: SentIcon,
    buttonClass:
      "border-violet-500/30 bg-violet-500/10 text-violet-400 hover:bg-violet-500/20",
    verb: "Send",
  },
  SAVE_NOTE: {
    label: "Save as note",
    icon: NoteIcon,
    buttonClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20",
    verb: "Save",
  },
  CREATE_CALENDAR_EVENT: {
    label: "Create calendar event",
    icon: Calendar01Icon,
    buttonClass:
      "border-cyan-500/30 bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20",
    verb: "Schedule",
  },
  CREATE_SCHEDULE: {
    label: "Start routine",
    icon: Clock01Icon,
    buttonClass:
      "border-cyan-500/30 bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20",
    verb: "Start",
  },
};
