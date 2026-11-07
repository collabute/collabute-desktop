import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@renderer/lib/utils";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import {
  findHighlightRange,
  type TranscriptFocus,
} from "@renderer/features/meetings/lib/transcript-focus";
import {
  createSpeakerColorMap,
  formatSpeaker as formatSpeakerLabel,
  speakerColorToDotClass,
  type SpeakerColorClass,
} from "@renderer/features/meetings/lib/speaker-colors";
import type {
  MeetingMode,
  MeetingTranscriptResponse,
  TranscriptSegment,
  DetectedAction,
} from "@shared/types";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon, Chat01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  useMeetingActions,
  useSetMeetingActionStatus,
  useDispatchMeetingAction,
} from "@renderer/hooks";
import {
  INTENT_TONE,
  INTENT_LABEL,
  INTENT_ICON,
  KIND_DISPLAY,
} from "@renderer/features/meetings/lib/meeting-action-display";
import { TranscriptSelectionPopover } from "./transcript-selection-popover";
import {
  notifyDispatchResult,
  type MeetingActionFeedback,
} from "@renderer/features/meetings/lib/meeting-action-dispatch";

export function resolveSavedSpeakerLabel(input: {
  speakerId?: string | null;
  speakerLabel?: string | null;
  speakerDisplayName?: string | null;
  participantLabelsById?: Map<string, string>;
  selfName?: string;
  externalCounterpartLabel?: string | null;
}): string {
  if (input.speakerDisplayName?.trim()) {
    return input.speakerDisplayName.trim();
  }
  const matchedParticipantLabel = input.speakerId
    ? input.participantLabelsById?.get(input.speakerId)
    : null;
  if (matchedParticipantLabel) {
    return matchedParticipantLabel;
  }

  if (input.speakerLabel === "me" && input.selfName) {
    return input.selfName;
  }

  if (
    input.externalCounterpartLabel &&
    input.speakerLabel?.startsWith("them-")
  ) {
    return input.externalCounterpartLabel;
  }

  if (input.speakerLabel?.startsWith("them-")) {
    return formatSpeakerLabel(input.speakerLabel);
  }

  return input.speakerLabel ?? t("Speaker");
}

function formatTimestamp(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safeSeconds / 3600);
  const m = Math.floor((safeSeconds % 3600) / 60);
  const s = Math.floor(safeSeconds % 60);
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const UNIX_TIMESTAMP_SECONDS_THRESHOLD = 1_000_000_000;
const MAX_PLAUSIBLE_MEETING_SECONDS = 8 * 60 * 60;

function getMeetingStartUnixSeconds(
  meetingStartAt?: string | null
): number | null {
  if (!meetingStartAt) return null;
  const parsed = Date.parse(meetingStartAt);
  if (Number.isNaN(parsed)) return null;
  return Math.floor(parsed / 1000);
}

function isSegmentIdLikeTimestamp(raw: string): boolean {
  return /^\d{5,}:\d{1,2}$/.test(raw.trim());
}

function parseElapsedSecondsFromBracketRaw(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || isSegmentIdLikeTimestamp(trimmed)) return null;

  const parts = trimmed.split(":").map((part) => parseInt(part, 10));
  if (parts.some((part) => Number.isNaN(part))) return null;

  if (parts.length === 3) {
    const [hours, minutes, seconds] = parts;
    if (hours > 24 || minutes > 59 || seconds > 59) return null;
    return hours * 3600 + minutes * 60 + seconds;
  }

  if (parts.length === 2) {
    const [minutes, seconds] = parts;
    if (minutes > 599 || seconds > 59) return null;
    return minutes * 60 + seconds;
  }

  return null;
}

export function normalizeTranscriptOffsetSeconds(
  rawStartTime: number,
  options: {
    meetingStartAt?: string | null;
    durationSeconds?: number | null;
  } = {}
): number {
  if (!Number.isFinite(rawStartTime) || rawStartTime < 0) return 0;

  const meetingStartUnix = getMeetingStartUnixSeconds(options.meetingStartAt);
  const durationCap =
    options.durationSeconds != null && options.durationSeconds > 0
      ? options.durationSeconds + 120
      : MAX_PLAUSIBLE_MEETING_SECONDS;

  let offset = rawStartTime;

  if (offset >= UNIX_TIMESTAMP_SECONDS_THRESHOLD) {
    if (meetingStartUnix != null) {
      offset = offset - meetingStartUnix;
    } else {
      return 0;
    }
  }

  if (offset > durationCap * 10) {
    const millisAsSeconds = Math.floor(offset / 1000);
    if (millisAsSeconds >= 0 && millisAsSeconds <= durationCap) {
      offset = millisAsSeconds;
    }
  }

  if (offset > durationCap) {
    offset = Math.min(offset, durationCap);
  }

  return Math.max(0, Math.floor(offset));
}

export function formatTranscriptBlockTimestamp(
  offsetSeconds: number,
  meetingStartAt?: string | null
): string {
  const normalizedOffset = Math.max(0, Math.floor(offsetSeconds));
  const meetingStartMs = meetingStartAt
    ? Date.parse(meetingStartAt)
    : Number.NaN;

  if (!Number.isNaN(meetingStartMs)) {
    const absoluteDate = new Date(meetingStartMs + normalizedOffset * 1000);
    const meetingDate = new Date(meetingStartMs);
    const sameDay =
      absoluteDate.getFullYear() === meetingDate.getFullYear() &&
      absoluteDate.getMonth() === meetingDate.getMonth() &&
      absoluteDate.getDate() === meetingDate.getDate();

    if (sameDay) {
      return new Intl.DateTimeFormat(getIntlLocale(), {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).format(absoluteDate);
    }

    return new Intl.DateTimeFormat(getIntlLocale(), {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(absoluteDate);
  }

  return formatTimestamp(normalizedOffset);
}

export function normalizeTranscriptText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function TranscriptBlockBody({
  text,
  highlightText,
}: {
  text: string;
  highlightText?: string | null;
}) {
  const normalizedText = normalizeTranscriptText(text);
  const highlightRange = findHighlightRange(normalizedText, highlightText);

  if (!highlightRange) {
    return (
      <p dir="auto" className="break-words">
        {normalizedText}
      </p>
    );
  }

  return (
    <p dir="auto" className="break-words">
      {normalizedText.slice(0, highlightRange.start)}
      <mark className="rounded bg-accent/20 px-0.5 text-foreground">
        {normalizedText.slice(highlightRange.start, highlightRange.end)}
      </mark>
      {normalizedText.slice(highlightRange.end)}
    </p>
  );
}

function TranscriptContextBanner({
  focus,
  onViewFullTranscript,
}: {
  focus: TranscriptFocus;
  onViewFullTranscript: () => void;
}) {
  const heading =
    focus.extractedItemType === "action"
      ? t("Showing 30 seconds of context around this action item")
      : focus.extractedItemType === "decision"
        ? t("Showing 30 seconds of context around this decision")
        : t("Showing 30 seconds of context around this match");

  return (
    <div className="mb-4 rounded-xl border border-accent/30 bg-accent/5 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium text-foreground">{heading}</p>
          {focus.highlightText ? (
            <p
              dir="auto"
              className="text-xs italic leading-relaxed text-muted-foreground"
            >
              “{focus.highlightText}”
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onViewFullTranscript}
          className="shrink-0 text-xs font-medium text-accent transition-colors hover:text-accent/80"
        >
          {t("View full transcript")}
        </button>
      </div>
    </div>
  );
}

const JUMP_MARKER_CANDIDATES_SECONDS = [5 * 60, 15 * 60, 30 * 60];

function buildJumpMarkers(
  durationSeconds: number | null | undefined
): number[] {
  if (!durationSeconds || durationSeconds <= 0) {
    return JUMP_MARKER_CANDIDATES_SECONDS;
  }
  return JUMP_MARKER_CANDIDATES_SECONDS.filter(
    (seconds) => seconds <= durationSeconds
  );
}

interface SavedSpeakerBlock {
  speaker: string;
  colorClass: SpeakerColorClass;
  startTime: number;
  texts: string[];
  firstSegId: string;
}

function groupSavedSegments(
  segments: MeetingTranscriptResponse["segments"],
  participantLabelsById?: Map<string, string>,
  selfName?: string,
  externalCounterpartLabel?: string | null
): SavedSpeakerBlock[] {
  const colorMapper = createSpeakerColorMap(selfName);
  const blocks: SavedSpeakerBlock[] = [];

  for (const seg of segments) {
    const speaker = resolveSavedSpeakerLabel({
      speakerId: seg.speakerId,
      speakerLabel: seg.speakerLabel,
      speakerDisplayName: seg.speakerDisplayName,
      participantLabelsById,
      selfName,
      externalCounterpartLabel,
    });
    const last = blocks.at(-1);

    if (last && last.speaker === speaker) {
      last.texts.push(seg.text);
    } else {
      blocks.push({
        speaker,
        colorClass: colorMapper.getColor(speaker),
        startTime: seg.startTime,
        texts: [seg.text],
        firstSegId: seg.id,
      });
    }
  }

  return blocks;
}

function groupParsedLines(lines: string[]): SavedSpeakerBlock[] {
  const colorMapper = createSpeakerColorMap();
  const blocks: SavedSpeakerBlock[] = [];

  for (const line of lines) {
    const match = line.match(/^\[([^\]]+)\]\s+(\w+(?:\s+\d+)?):\s*(.*)$/);
    if (!match) continue;

    const [, rawTime, speaker, text] = match;
    const last = blocks.at(-1);
    const elapsedSeconds = parseElapsedSecondsFromBracketRaw(rawTime);

    if (last && last.speaker === speaker) {
      last.texts.push(text);
    } else {
      blocks.push({
        speaker,
        colorClass: colorMapper.getColor(speaker),
        startTime: elapsedSeconds ?? 0,
        texts: [text],
        firstSegId: `line-${blocks.length}`,
      });
    }
  }

  return blocks;
}

interface SpeakerBlock {
  speaker: string;
  colorClass: SpeakerColorClass;
  segments: Array<{
    id: string;
    text: string;
    isFinal: boolean;
    startTime: number;
  }>;
}

function groupConsecutiveSegments(
  segments: TranscriptSegment[],
  selfName?: string
): SpeakerBlock[] {
  const colorMapper = createSpeakerColorMap(selfName);
  const blocks: SpeakerBlock[] = [];

  for (const seg of segments) {
    const speaker =
      seg.speakerDisplayName?.trim() ||
      formatSpeakerLabel(seg.speaker, seg.source, selfName);
    const last = blocks.at(-1);

    if (last && last.speaker === speaker) {
      last.segments.push({
        id: seg.id,
        text: seg.text,
        isFinal: seg.isFinal,
        startTime: seg.startTime,
      });
    } else {
      blocks.push({
        speaker,
        colorClass: colorMapper.getColor(speaker),
        segments: [
          {
            id: seg.id,
            text: seg.text,
            isFinal: seg.isFinal,
            startTime: seg.startTime,
          },
        ],
      });
    }
  }

  return blocks;
}

interface TimelineBlock {
  id: string;
  speaker: string;
  colorClass: SpeakerColorClass;
  startTime: number;
  timestampLabel: string;
  content: ReactNode;
}

interface TranscriptTimelineViewProps {
  blocks: TimelineBlock[];
  durationSeconds?: number | null;
  meetingStartAt?: string | null;
  animateEntries?: boolean;
  scrollToBlockId?: string | null;
  highlightedBlockId?: string | null;
  /** Pending smart actions to anchor onto blocks. */
  actions?: DetectedAction[];
  onActionApprove?: (action: DetectedAction) => void;
  onActionDismiss?: (action: DetectedAction) => void;
}

function resolveTimelineBlockTiming(input: {
  rawStartTime: number;
  meetingStartAt?: string | null;
  durationSeconds?: number | null;
}): { startTime: number; timestampLabel: string } {
  const startTime = normalizeTranscriptOffsetSeconds(input.rawStartTime, {
    meetingStartAt: input.meetingStartAt,
    durationSeconds: input.durationSeconds,
  });

  return {
    startTime,
    timestampLabel: formatTranscriptBlockTimestamp(
      startTime,
      input.meetingStartAt
    ),
  };
}

interface TimelineBlockSource {
  id: string;
  /**
   * Everything the block's rendered output depends on. When these are equal
   * (Object.is, element by element) to the previous render's, the previous
   * TimelineBlock object is reused so its memoized card skips re-rendering.
   */
  deps: readonly unknown[];
  build: () => TimelineBlock;
}

function areDepsEqual(a: readonly unknown[], b: readonly unknown[]): boolean {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) {
    if (!Object.is(a[index], b[index])) return false;
  }
  return true;
}

/**
 * Builds timeline blocks, reusing the previous render's block object for every
 * block whose inputs didn't change (and the previous array when none did).
 * During a live meeting only the block that received a segment re-renders.
 */
function useStableTimelineBlocks(
  sources: TimelineBlockSource[]
): TimelineBlock[] {
  const cacheRef = useRef<{
    entries: Map<string, { deps: readonly unknown[]; block: TimelineBlock }>;
    blocks: TimelineBlock[];
  }>({ entries: new Map(), blocks: [] });

  const previous = cacheRef.current;
  const entries = new Map<
    string,
    { deps: readonly unknown[]; block: TimelineBlock }
  >();
  const blocks = sources.map((source) => {
    const cached = previous.entries.get(source.id);
    const block =
      cached && areDepsEqual(cached.deps, source.deps)
        ? cached.block
        : source.build();
    entries.set(source.id, { deps: source.deps, block });
    return block;
  });

  const unchanged =
    blocks.length === previous.blocks.length &&
    blocks.every((block, index) => block === previous.blocks[index]);
  const result = unchanged ? previous.blocks : blocks;
  cacheRef.current = { entries, blocks: result };
  return result;
}

export function formatTranscriptTimestamp(seconds: number): string {
  return formatTimestamp(seconds);
}

export interface TranscriptDisplayStats {
  wordCount: number | null;
  durationSeconds: number | null;
  speakerCount: number;
}

function countTranscriptWords(segments: TranscriptSegment[]): number {
  return segments
    .map((segment) => segment.text.trim())
    .filter(Boolean)
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;
}

function estimateTranscriptDurationSeconds(
  segments: TranscriptSegment[],
  meetingStartAt?: string | null
): number | null {
  if (segments.length === 0) return null;
  const offsets = segments.map((segment) =>
    normalizeTranscriptOffsetSeconds(segment.startTime, { meetingStartAt })
  );
  return Math.max(0, Math.ceil(Math.max(...offsets)));
}

function countLiveSpeakers(
  segments: TranscriptSegment[],
  selfName?: string
): number {
  const speakers = new Set<string>();
  for (const segment of segments) {
    const speaker = formatSpeakerLabel(
      segment.speaker,
      segment.source,
      selfName
    );
    if (speaker) {
      speakers.add(speaker);
    }
  }
  return speakers.size;
}

export function getTranscriptDisplayStats(input: {
  transcript?: MeetingTranscriptResponse | null;
  liveSegments?: TranscriptSegment[];
  selfName?: string;
  meetingStartAt?: string | null;
  participantLabelsById?: Map<string, string>;
  externalCounterpartLabel?: string | null;
}): TranscriptDisplayStats | null {
  if (input.liveSegments && input.liveSegments.length > 0) {
    return {
      wordCount: countTranscriptWords(input.liveSegments),
      durationSeconds:
        estimateTranscriptDurationSeconds(
          input.liveSegments,
          input.meetingStartAt
        ) ?? null,
      speakerCount: countLiveSpeakers(input.liveSegments, input.selfName),
    };
  }

  if (!input.transcript) return null;

  const speakerCount = input.transcript.segments?.length
    ? new Set(
        input.transcript.segments.map((segment) =>
          resolveSavedSpeakerLabel({
            speakerId: segment.speakerId,
            speakerLabel: segment.speakerLabel,
            speakerDisplayName: segment.speakerDisplayName,
            participantLabelsById: input.participantLabelsById,
            selfName: input.selfName,
            externalCounterpartLabel: input.externalCounterpartLabel,
          })
        )
      ).size
    : 0;

  return {
    wordCount: input.transcript.wordCount,
    durationSeconds: input.transcript.durationSeconds,
    speakerCount,
  };
}

function SpeakerLegendBar({
  speakers,
  activeSpeaker,
  onToggleSpeaker,
}: {
  speakers: Array<{ speaker: string; colorClass: SpeakerColorClass }>;
  activeSpeaker: string | null;
  onToggleSpeaker: (speaker: string) => void;
}) {
  if (speakers.length === 0) return null;

  return (
    <div className="sticky top-0 z-20 mb-5 w-full border-b border-border bg-background/95 py-3 backdrop-blur-md">
      <div className="flex items-center gap-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <span className="text-eyebrow me-1 shrink-0">{t("Speakers")}</span>
        <div className="flex shrink-0 items-center gap-1.5">
          {speakers.map(({ speaker, colorClass }) => {
            const isActive = activeSpeaker === speaker;
            return (
              <button
                key={speaker}
                type="button"
                aria-pressed={isActive}
                onClick={() => onToggleSpeaker(speaker)}
                className={cn(
                  "flex h-7 shrink-0 items-center gap-2 rounded-full border px-3 text-xs font-medium transition-colors active:scale-[0.97]",
                  isActive
                    ? "border-transparent bg-foreground/[0.1] text-foreground"
                    : "border-border text-muted-foreground hover:border-foreground/25 hover:text-foreground"
                )}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    speakerColorToDotClass(colorClass)
                  )}
                />
                <span dir="auto">{speaker}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const TranscriptTimelineCard = memo(function TranscriptTimelineCard({
  block,
  blockRef,
  animateEntry,
  isHighlighted,
  action,
  onActionApprove,
  onActionDismiss,
}: {
  block: TimelineBlock;
  blockRef?: (node: HTMLDivElement | null) => void;
  animateEntry?: boolean;
  isHighlighted?: boolean;
  /** Smart-action detected on this block (PENDING only). */
  action?: DetectedAction;
  onActionApprove?: (action: DetectedAction) => void;
  onActionDismiss?: (action: DetectedAction) => void;
}) {
  const tone = action ? INTENT_TONE[action.intent] : null;
  const kindDisplay = action ? KIND_DISPLAY[action.proposal.kind] : null;
  const card = (
    <div
      ref={blockRef}
      className={cn(
        "group relative ps-9",
        isHighlighted &&
          "rounded-[14px] ring-2 ring-accent/40 ring-offset-2 ring-offset-background"
      )}
      data-transcript-block-id={block.id}
    >
      <div
        className={cn(
          "absolute start-2.5 z-10 size-1.5 rounded-full ring-[6px] ring-background transition-transform duration-200 group-hover:scale-125",
          action ? "top-6" : "top-[19px]",
          tone ? tone.dot : speakerColorToDotClass(block.colorClass)
        )}
      />
      <div
        className={cn(
          "transition-colors duration-200",
          action
            ? cn("rounded-[16px] border bg-card p-4", tone?.border)
            : "rounded-[12px] px-4 py-3 hover:bg-foreground/[0.025]"
        )}
      >
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span
            dir="auto"
            className={cn("text-[12.5px] font-semibold", block.colorClass)}
          >
            {block.speaker}
          </span>
          <div className="flex items-center gap-2">
            {action && tone ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-micro font-semibold uppercase tracking-wide",
                  tone.border,
                  tone.chipBg
                )}
              >
                <HugeiconsIcon icon={INTENT_ICON[action.intent]} size={11} />
                {INTENT_LABEL[action.intent]}
              </span>
            ) : null}
            <span className="font-mono text-[10.5px] tabular-nums text-muted-foreground">
              {block.timestampLabel}
            </span>
          </div>
        </div>
        <div className="text-[14.5px] leading-[1.65] text-foreground/88">
          {block.content}
        </div>

        {action && kindDisplay && (onActionApprove || onActionDismiss) ? (
          <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
            <Button
              size="sm"
              variant="outline"
              className={cn("rounded-full", kindDisplay.buttonClass)}
              onClick={() => onActionApprove?.(action)}
            >
              {kindDisplay.isChat ? (
                <HugeiconsIcon icon={Chat01Icon} size={14} />
              ) : null}
              {kindDisplay.verb}
            </Button>
            <span
              dir="auto"
              className="min-w-0 flex-1 truncate text-caption text-muted-foreground"
            >
              {action.proposal.title}
            </span>
            <Button
              size="icon-sm"
              variant="ghost"
              className="rounded-full text-muted-foreground"
              onClick={() => onActionDismiss?.(action)}
              aria-label={t("Dismiss suggestion")}
            >
              <HugeiconsIcon icon={Cancel01Icon} size={14} />
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );

  if (!animateEntry) return card;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
    >
      {card}
    </motion.div>
  );
});

function TranscriptJumpSidebar({
  markers,
  onJump,
  meetingStartAt,
}: {
  markers: number[];
  onJump: (seconds: number) => void;
  meetingStartAt?: string | null;
}) {
  if (markers.length === 0) return null;

  return (
    <aside className="sticky top-6 hidden h-fit border-s border-border ps-6 pt-16 xl:block">
      <div className="text-eyebrow mb-6">{t("Timeline")}</div>
      <div className="space-y-6">
        {markers.map((seconds) => (
          <button
            key={seconds}
            type="button"
            onClick={() => onJump(seconds)}
            className="group block w-full text-start"
          >
            <div className="font-mono text-caption text-muted-foreground transition-colors group-hover:text-lavender">
              {formatTranscriptBlockTimestamp(seconds, meetingStartAt)}
            </div>
            <div className="mt-1.5 h-px w-4 bg-border transition-all duration-300 group-hover:w-full group-hover:bg-accent/50" />
          </button>
        ))}
      </div>
    </aside>
  );
}

function TranscriptTimelineView({
  blocks,
  durationSeconds,
  meetingStartAt,
  animateEntries = false,
  scrollToBlockId,
  highlightedBlockId,
  actions,
  onActionApprove,
  onActionDismiss,
}: TranscriptTimelineViewProps) {
  const [activeSpeaker, setActiveSpeaker] = useState<string | null>(null);
  const blockRefs = useRef(new Map<string, HTMLDivElement>());
  const hasScrolledToFocusRef = useRef(false);

  useEffect(() => {
    hasScrolledToFocusRef.current = false;
  }, [scrollToBlockId]);

  useEffect(() => {
    if (!scrollToBlockId || hasScrolledToFocusRef.current) return;
    const targetNode = blockRefs.current.get(scrollToBlockId);
    if (!targetNode) return;
    hasScrolledToFocusRef.current = true;
    targetNode.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [blocks, scrollToBlockId]);

  const speakers = useMemo(() => {
    const seen = new Map<string, SpeakerColorClass>();
    for (const block of blocks) {
      if (!seen.has(block.speaker)) {
        seen.set(block.speaker, block.colorClass);
      }
    }
    return Array.from(seen.entries()).map(([speaker, colorClass]) => ({
      speaker,
      colorClass,
    }));
  }, [blocks]);

  const visibleBlocks = useMemo(
    () =>
      activeSpeaker
        ? blocks.filter((block) => block.speaker === activeSpeaker)
        : blocks,
    [activeSpeaker, blocks]
  );

  // Anchor each PENDING action to a block: prefer exact segment-id match,
  // fall back to the block whose time range contains the action's start.
  const actionByBlockId = useMemo(() => {
    const map = new Map<string, DetectedAction>();
    if (!actions?.length) return map;
    const ordered = [...blocks].sort((a, b) => a.startTime - b.startTime);
    for (const action of actions) {
      if (action.status !== "PENDING") continue;
      let target = action.span.segmentId
        ? ordered.find((b) => b.id === action.span.segmentId)
        : undefined;
      if (!target && action.span.startTime != null) {
        for (let i = 0; i < ordered.length; i++) {
          const start = ordered[i].startTime;
          const next = ordered[i + 1]?.startTime ?? Infinity;
          if (action.span.startTime >= start && action.span.startTime < next) {
            target = ordered[i];
            break;
          }
        }
      }
      if (target && !map.has(target.id)) {
        map.set(target.id, action);
      }
    }
    return map;
  }, [actions, blocks]);

  const jumpMarkers = buildJumpMarkers(durationSeconds);

  const scrollToTimestamp = (targetSeconds: number) => {
    const target =
      visibleBlocks.find((block) => block.startTime >= targetSeconds) ??
      visibleBlocks.at(-1);
    if (!target) return;
    blockRefs.current
      .get(target.id)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // One stable ref callback per block id, so memoized cards aren't re-rendered
  // (and their refs detached/re-attached) just because this view rendered.
  const blockRefCallbacks = useRef(
    new Map<string, (node: HTMLDivElement | null) => void>()
  );
  const setBlockRef = (id: string) => {
    let callback = blockRefCallbacks.current.get(id);
    if (!callback) {
      callback = (node: HTMLDivElement | null) => {
        if (node) {
          blockRefs.current.set(id, node);
        } else {
          // Block unmounted: forget its callback too so the map can't grow
          // without bound (a remount gets a fresh one). Only if it's still
          // this callback, so a detached older one can't drop its replacement.
          blockRefs.current.delete(id);
          if (blockRefCallbacks.current.get(id) === callback) {
            blockRefCallbacks.current.delete(id);
          }
        }
      };
      blockRefCallbacks.current.set(id, callback);
    }
    return callback;
  };

  return (
    <div className="grid grid-cols-1 gap-8 pb-8 xl:grid-cols-[1fr_120px]">
      <div className="relative">
        <SpeakerLegendBar
          speakers={speakers}
          activeSpeaker={activeSpeaker}
          onToggleSpeaker={(speaker) =>
            setActiveSpeaker((current) =>
              current === speaker ? null : speaker
            )
          }
        />

        <div className="relative space-y-2">
          {visibleBlocks.length > 0 && (
            <div className="absolute bottom-6 start-[13px] top-6 w-px bg-border" />
          )}

          {animateEntries ? (
            <AnimatePresence initial={false}>
              {visibleBlocks.map((block) => (
                <TranscriptTimelineCard
                  key={block.id}
                  block={block}
                  blockRef={setBlockRef(block.id)}
                  animateEntry
                  isHighlighted={block.id === highlightedBlockId}
                  action={actionByBlockId.get(block.id)}
                  onActionApprove={onActionApprove}
                  onActionDismiss={onActionDismiss}
                />
              ))}
            </AnimatePresence>
          ) : (
            visibleBlocks.map((block) => (
              <TranscriptTimelineCard
                key={block.id}
                block={block}
                blockRef={setBlockRef(block.id)}
                isHighlighted={block.id === highlightedBlockId}
                action={actionByBlockId.get(block.id)}
                onActionApprove={onActionApprove}
                onActionDismiss={onActionDismiss}
              />
            ))
          )}
        </div>
      </div>

      <TranscriptJumpSidebar
        markers={jumpMarkers}
        meetingStartAt={meetingStartAt}
        onJump={scrollToTimestamp}
      />
    </div>
  );
}

export function TranscriptContent({
  transcript,
  meetingId,
  participantLabelsById,
  selfName,
  externalCounterpartLabel,
  meetingStartAt,
  transcriptFocus,
  onAskAI,
}: {
  transcript: MeetingTranscriptResponse;
  meetingId?: string | null;
  /**
   * Meeting mode intentionally does not alter transcript presentation.
   * Conference-room meetings use the same speaker timeline as standard ones.
   */
  mode?: MeetingMode | null;
  participantLabelsById?: Map<string, string>;
  selfName?: string;
  externalCounterpartLabel?: string | null;
  meetingStartAt?: string | null;
  transcriptFocus?: TranscriptFocus | null;
  /** Open the meeting AI chat pre-seeded with a prompt (ASK_AI dispatches). */
  onAskAI?: (prompt: string) => void;
}) {
  const [showFullTranscript, setShowFullTranscript] = useState(false);
  const [actionFeedback, setActionFeedback] =
    useState<MeetingActionFeedback>(null);
  const transcriptRootRef = useRef<HTMLDivElement | null>(null);
  const { data: actionData } = useMeetingActions(meetingId ?? null);
  const setActionStatus = useSetMeetingActionStatus(meetingId ?? null);
  const dispatchAction = useDispatchMeetingAction(meetingId ?? null);
  const detectedActions = actionData?.actions;
  // Stable handlers keep the memoized transcript cards from re-rendering on
  // every parent render. The latest onAskAI is read at call time.
  const onAskAIRef = useRef(onAskAI);
  onAskAIRef.current = onAskAI;
  const dispatchActionMutate = dispatchAction.mutate;
  const setActionStatusMutate = setActionStatus.mutate;
  const handleActionApprove = useCallback(
    (action: DetectedAction) =>
      dispatchActionMutate(action, {
        onSuccess: (result) =>
          setActionFeedback(
            notifyDispatchResult(action, result, onAskAIRef.current)
          ),
        onError: (error) =>
          setActionFeedback({
            tone: "error",
            message:
              error instanceof Error
                ? error.message
                : t("Couldn't complete the action"),
          }),
      }),
    [dispatchActionMutate]
  );
  const handleActionDismiss = useCallback(
    (action: DetectedAction) =>
      setActionStatusMutate({ actionId: action.id, status: "DISMISSED" }),
    [setActionStatusMutate]
  );
  const hasSegments = transcript.segments && transcript.segments.length > 0;
  const isContextMode = Boolean(transcriptFocus) && !showFullTranscript;

  useEffect(() => {
    setShowFullTranscript(false);
  }, [transcriptFocus]);

  const visibleSegments = useMemo(() => {
    if (!hasSegments || !transcriptFocus || showFullTranscript) {
      return transcript.segments;
    }

    const durationSeconds = transcript.durationSeconds;
    const windowStart = Math.max(0, transcriptFocus.startTime - 30);
    const windowEnd =
      (transcriptFocus.endTime ?? transcriptFocus.startTime) + 30;

    return transcript.segments.filter((segment) => {
      const start = normalizeTranscriptOffsetSeconds(segment.startTime, {
        meetingStartAt,
        durationSeconds,
      });
      const end = normalizeTranscriptOffsetSeconds(segment.endTime, {
        meetingStartAt,
        durationSeconds,
      });
      return end >= windowStart && start <= windowEnd;
    });
  }, [
    hasSegments,
    meetingStartAt,
    showFullTranscript,
    transcript.durationSeconds,
    transcript.segments,
    transcriptFocus,
  ]);

  const blocks = useMemo(() => {
    if (hasSegments) {
      return groupSavedSegments(
        visibleSegments,
        participantLabelsById,
        selfName,
        externalCounterpartLabel
      );
    }
    const lines = transcript.fullText.split("\n").filter((l) => l.trim());
    return groupParsedLines(lines);
  }, [
    visibleSegments,
    hasSegments,
    transcript.fullText,
    participantLabelsById,
    selfName,
    externalCounterpartLabel,
  ]);

  const highlightedBlockId = useMemo(() => {
    if (!transcriptFocus) return null;
    if (transcriptFocus.primarySegmentId) {
      return transcriptFocus.primarySegmentId;
    }
    return blocks[0]?.firstSegId ?? null;
  }, [blocks, transcriptFocus]);

  const scrollToBlockId = highlightedBlockId;

  const durationSeconds = hasSegments ? transcript.durationSeconds : null;
  const focusHighlightText = transcriptFocus?.highlightText;
  const timelineBlockSources = useMemo(
    () =>
      blocks.map((block): TimelineBlockSource => {
        const { startTime, timestampLabel } = resolveTimelineBlockTiming({
          rawStartTime: block.startTime,
          meetingStartAt,
          durationSeconds,
        });
        const text = block.texts.join(" ");
        const highlightText =
          block.firstSegId === highlightedBlockId ? focusHighlightText : null;
        return {
          id: block.firstSegId,
          deps: [
            block.speaker,
            block.colorClass,
            startTime,
            timestampLabel,
            text,
            highlightText,
          ],
          build: () => ({
            id: block.firstSegId,
            speaker: block.speaker,
            colorClass: block.colorClass,
            startTime,
            timestampLabel,
            content: (
              <TranscriptBlockBody text={text} highlightText={highlightText} />
            ),
          }),
        };
      }),
    [
      blocks,
      meetingStartAt,
      durationSeconds,
      highlightedBlockId,
      focusHighlightText,
    ]
  );
  const timelineBlocks = useStableTimelineBlocks(timelineBlockSources);

  return (
    <div ref={transcriptRootRef} className="w-full min-w-0">
      {isContextMode && transcriptFocus ? (
        <TranscriptContextBanner
          focus={transcriptFocus}
          onViewFullTranscript={() => setShowFullTranscript(true)}
        />
      ) : null}
      {actionFeedback ? (
        <InlineNotice tone={actionFeedback.tone} className="mb-4">
          {actionFeedback.message}
        </InlineNotice>
      ) : null}
      <TranscriptTimelineView
        blocks={timelineBlocks}
        durationSeconds={durationSeconds}
        meetingStartAt={meetingStartAt}
        scrollToBlockId={scrollToBlockId}
        highlightedBlockId={highlightedBlockId}
        actions={detectedActions}
        onActionApprove={handleActionApprove}
        onActionDismiss={handleActionDismiss}
      />
      <TranscriptSelectionPopover
        containerRef={transcriptRootRef}
        meetingId={meetingId}
        onFeedback={setActionFeedback}
      />
    </div>
  );
}

function AnimatedWords({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const words = text.split(/(\s+)/);

  return (
    <span className={className}>
      {words.map((word, i) => (
        <motion.span
          key={`${i}-${word}`}
          initial={{ opacity: 0, filter: "blur(4px)" }}
          animate={{ opacity: 1, filter: "blur(0px)" }}
          transition={{
            duration: 0.25,
            delay: i * 0.03,
            ease: "easeOut",
          }}
        >
          {word}
        </motion.span>
      ))}
    </span>
  );
}

function LiveTranscriptBlockText({
  segments,
  isLatestBlock,
}: {
  segments: SpeakerBlock["segments"];
  isLatestBlock: boolean;
}) {
  return (
    <p dir="auto" className="break-words">
      {segments.map((seg, segIdx) => {
        const isLastSegInBlock =
          isLatestBlock && segIdx === segments.length - 1;

        if (isLastSegInBlock && !seg.isFinal) {
          return (
            <AnimatedWords
              key={seg.id}
              text={seg.text}
              className="text-foreground/50"
            />
          );
        }

        return (
          <span
            key={seg.id}
            className={cn(!seg.isFinal && "text-foreground/50")}
          >
            {seg.text}
            {segIdx < segments.length - 1 ? " " : ""}
          </span>
        );
      })}
    </p>
  );
}

function LiveWaveformIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M12 3v18M8 8v8M16 8v8M4 11v2M20 11v2" strokeLinecap="round" />
    </svg>
  );
}

function estimateDurationSeconds(
  segments: TranscriptSegment[],
  meetingStartAt?: string | null
): number | null {
  return estimateTranscriptDurationSeconds(segments, meetingStartAt);
}

export function LiveTranscriptContent({
  segments,
  selfName,
  meetingStartAt,
  connectionPhase = "live",
}: {
  segments: TranscriptSegment[];
  selfName?: string;
  /**
   * Meeting mode intentionally does not alter transcript presentation.
   * Conference-room meetings use the same speaker timeline as standard ones.
   */
  mode?: MeetingMode | null;
  meetingStartAt?: string | null;
  /** Soften empty state while audio/WS are still connecting. */
  connectionPhase?: "connecting" | "live";
}) {
  const blocks = useMemo(
    () => groupConsecutiveSegments(segments, selfName),
    [segments, selfName]
  );
  const durationSeconds = useMemo(
    () => estimateDurationSeconds(segments, meetingStartAt),
    [segments, meetingStartAt]
  );
  const timelineBlockSources = useMemo(() => {
    const lastBlockIdx = blocks.length - 1;
    return blocks.map((block, blockIdx): TimelineBlockSource => {
      const isLatestBlock = blockIdx === lastBlockIdx;
      const id = block.segments[0]?.id ?? `block-${blockIdx}`;
      const { startTime, timestampLabel } = resolveTimelineBlockTiming({
        rawStartTime: block.segments[0]?.startTime ?? 0,
        meetingStartAt,
        durationSeconds,
      });
      const segmentDeps: unknown[] = [];
      for (const seg of block.segments) {
        segmentDeps.push(seg.id, seg.text, seg.isFinal);
      }
      return {
        id,
        deps: [
          block.speaker,
          block.colorClass,
          startTime,
          timestampLabel,
          isLatestBlock,
          ...segmentDeps,
        ],
        build: () => ({
          id,
          speaker: block.speaker,
          colorClass: block.colorClass,
          startTime,
          timestampLabel,
          content: (
            <LiveTranscriptBlockText
              segments={block.segments}
              isLatestBlock={isLatestBlock}
            />
          ),
        }),
      };
    });
  }, [blocks, meetingStartAt, durationSeconds]);
  const timelineBlocks = useStableTimelineBlocks(timelineBlockSources);

  if (segments.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 motion-safe:animate-fade-in">
        <div className="relative mb-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted/40">
            <LiveWaveformIcon
              className={cn(
                "h-6 w-6 text-muted-foreground/70",
                connectionPhase === "live" && "motion-safe:animate-pulse"
              )}
            />
          </div>
          <div
            className={cn(
              "absolute inset-0 rounded-full border border-muted-foreground/15",
              connectionPhase === "connecting"
                ? "motion-safe:animate-pulse"
                : "motion-safe:animate-ping"
            )}
          />
        </div>
        <p className="text-sm text-muted-foreground/80">
          {connectionPhase === "connecting"
            ? t("Getting ready…")
            : t("Speak to begin the transcript")}
        </p>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0">
      <TranscriptTimelineView
        blocks={timelineBlocks}
        durationSeconds={durationSeconds}
        meetingStartAt={meetingStartAt}
        animateEntries
      />
    </div>
  );
}
