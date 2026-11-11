import {
  MAX_CLEAN_SEGMENTS,
  type DictationCleanContext,
  type DictationCleanRequest,
  type DictationCleanResult,
} from "./dictation-clean-client";
import {
  DictationSegmenter,
  MAX_SEGMENT_CHARS,
  type DictationSegment,
} from "./dictation-segmenter";
import {
  countWords,
  dropLastClause,
  endsSentence,
  lastListItem,
  localCleanDictation,
  splitLeadingScratch,
  startsListItem,
  type DictationStyle,
} from "./local-clean";

/** Settled words this quiet for this long end a segment. */
export const SEGMENT_PAUSE_MS = 700;
/** On commit, what's not cleaned yet gets this long before the local pass. */
export const COMMIT_CLEAN_BUDGET_MS = 400;
/** Shorter dictations never wait on the network. */
export const MIN_AI_WORDS = 6;

export interface LiveCleanTimers {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

const REAL_TIMERS: LiveCleanTimers = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) =>
    clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/**
 * Why the AI did or didn't clean this dictation, for analytics.
 * - live: the gateway was asked.
 * - off: the user turned "Clean up as I talk" off.
 * - short: under MIN_AI_WORDS.
 * - unavailable: the endpoint isn't there, or rate limited us.
 * - cancelled: the dictation was discarded.
 */
export type LiveCleanMode =
  | "live"
  | "off"
  | "short"
  | "unavailable"
  | "cancelled";

export interface LiveCleanOutcome {
  text: string;
  /** Segments pasted as the gateway cleaned them. */
  aiSegments: number;
  /** Segments pasted after the local pass only. */
  localSegments: number;
  mode: LiveCleanMode;
}

export interface LiveCleanOptions {
  /** "Clean up as I talk" is on and the endpoint isn't known to be missing. */
  aiEnabled: boolean;
  clean: (request: DictationCleanRequest) => Promise<DictationCleanResult>;
  /** The endpoint answered 404. */
  onUnavailable?: () => void;
  language?: string;
  /** Dictionary words sent with each request as spelling hints. */
  vocabulary?: string[];
  timers?: LiveCleanTimers;
  pauseMs?: number;
  commitBudgetMs?: number;
  minAiWords?: number;
}

interface Cached {
  revision: number;
  text: string;
}

interface InFlight {
  revision: number;
  done: Promise<void>;
}

/**
 * Cleans one Flow dictation while it's being spoken. The settled transcript
 * comes in as it grows; each stable segment is sent to the gateway in the
 * background and cached. On commit, only what's left (and anything that
 * changed since) is sent, with a hard budget, and the local pass covers
 * whatever isn't back in time. Nothing here ever waits on the network
 * except that budget.
 */
export class LiveDictationCleaner {
  private readonly segmenter = new DictationSegmenter();
  private readonly cleaned = new Map<string, Cached>();
  private readonly inFlight = new Map<string, InFlight>();
  private readonly controllers = new Set<AbortController>();
  private readonly timers: LiveCleanTimers;
  private readonly pauseMs: number;
  private readonly budgetMs: number;
  private readonly minAiWords: number;
  private context: { app?: string; bundleId?: string; style: DictationStyle } =
    {
      style: "default",
    };
  private pauseTimer: unknown = null;
  private lastSettled = "";
  /** The gateway said 404 or 429: nothing more is sent this dictation. */
  private aiStopped = false;
  private cancelled = false;
  private finished = false;

  constructor(private readonly options: LiveCleanOptions) {
    this.timers = options.timers ?? REAL_TIMERS;
    this.pauseMs = options.pauseMs ?? SEGMENT_PAUSE_MS;
    this.budgetMs = options.commitBudgetMs ?? COMMIT_CLEAN_BUDGET_MS;
    this.minAiWords = options.minAiWords ?? MIN_AI_WORDS;
  }

  /** The app being dictated into, once it's known. */
  setContext(context: {
    app?: string;
    bundleId?: string;
    style: DictationStyle;
  }): void {
    this.context = context;
  }

  get style(): DictationStyle {
    return this.context.style;
  }

  /** The settled (finalized) transcript so far, dictionary applied. */
  pushSettled(text: string): void {
    if (this.cancelled || this.finished || text === this.lastSettled) return;
    this.lastSettled = text;
    this.segmenter.update(text);
    this.schedulePause();
    this.dispatch();
  }

  /** The dictation was discarded: drop everything and abort what's in flight. */
  cancel(): void {
    this.cancelled = true;
    this.clearPause();
    this.abortAll();
  }

  async finish(finalText: string): Promise<LiveCleanOutcome> {
    this.finished = true;
    this.clearPause();
    const { segments, tail } = this.segmenter.finish(finalText);
    const all = [...segments, ...tail];
    const mode = this.modeFor(finalText);

    if (mode === "live") {
      const waits: Promise<void>[] = [];
      const needed: DictationSegment[] = [];
      for (const segment of all) {
        const flight = this.inFlight.get(segment.id);
        if (this.isFresh(segment)) continue;
        if (flight?.revision === segment.revision) waits.push(flight.done);
        else if (this.sendable(segment)) needed.push(segment);
      }
      if (needed.length) {
        waits.push(this.send(needed.slice(0, MAX_CLEAN_SEGMENTS)));
      }
      if (waits.length) await this.within(Promise.allSettled(waits));
    }
    // Late answers are of no use once the text is pasted.
    this.abortAll();

    const assembled = this.assemble(all, mode === "live");
    return { ...assembled, mode };
  }

  private modeFor(finalText: string): LiveCleanMode {
    if (this.cancelled) return "cancelled";
    if (!this.options.aiEnabled) return "off";
    if (countWords(finalText) < this.minAiWords) return "short";
    if (this.aiStopped) return "unavailable";
    return "live";
  }

  private schedulePause(): void {
    this.clearPause();
    this.pauseTimer = this.timers.setTimeout(() => {
      this.pauseTimer = null;
      if (this.cancelled || this.finished) return;
      this.segmenter.update(this.lastSettled, { pause: true });
      this.dispatch();
    }, this.pauseMs);
  }

  private clearPause(): void {
    if (this.pauseTimer === null) return;
    this.timers.clearTimeout(this.pauseTimer);
    this.pauseTimer = null;
  }

  /** Sends every stable segment that isn't cleaned or on its way. */
  private dispatch(): void {
    if (!this.options.aiEnabled || this.aiStopped || this.cancelled) return;
    if (this.segmenter.wordCount() < this.minAiWords) return;
    const pending = this.segmenter
      .segments()
      .filter(
        (segment) =>
          !this.isFresh(segment) &&
          this.inFlight.get(segment.id)?.revision !== segment.revision &&
          this.sendable(segment)
      );
    for (let index = 0; index < pending.length; index += MAX_CLEAN_SEGMENTS) {
      void this.send(pending.slice(index, index + MAX_CLEAN_SEGMENTS));
    }
  }

  private send(batch: DictationSegment[]): Promise<void> {
    const controller = new AbortController();
    this.controllers.add(controller);
    const context: DictationCleanContext = {
      ...(this.context.app ? { app: this.context.app } : {}),
      ...(this.context.bundleId ? { bundleId: this.context.bundleId } : {}),
      style: this.context.style,
      ...(this.options.vocabulary?.length
        ? { vocabulary: this.options.vocabulary }
        : {}),
    };
    const previous = this.previousText(batch[0].id);
    if (previous) context.previous = previous;

    const done = this.options
      .clean({
        segments: batch.map((segment) => ({
          id: segment.id,
          text: splitLeadingScratch(segment.text).rest,
        })),
        context,
        language: this.options.language,
        signal: controller.signal,
      })
      .catch((): DictationCleanResult => ({ status: "failed" }))
      .then((result) => {
        this.controllers.delete(controller);
        if (this.cancelled) return;
        if (result.status === "ok") {
          for (const segment of batch) {
            const text = result.segments.get(segment.id);
            if (text !== undefined) {
              this.cleaned.set(segment.id, {
                revision: segment.revision,
                text,
              });
            }
          }
        } else if (result.status === "unavailable") {
          this.aiStopped = true;
          this.options.onUnavailable?.();
        } else if (result.status === "rate_limited") {
          this.aiStopped = true;
        }
      })
      .finally(() => {
        for (const segment of batch) {
          if (this.inFlight.get(segment.id)?.done === done) {
            this.inFlight.delete(segment.id);
          }
        }
      });
    for (const segment of batch) {
      this.inFlight.set(segment.id, { revision: segment.revision, done });
    }
    return done;
  }

  /** Resolves when `work` does or the commit budget runs out, whichever is first. */
  private within(work: Promise<unknown>): Promise<void> {
    let handle: unknown = null;
    const budget = new Promise<void>((resolve) => {
      handle = this.timers.setTimeout(resolve, this.budgetMs);
    });
    return Promise.race([work.then(() => undefined), budget]).finally(() => {
      this.timers.clearTimeout(handle);
    });
  }

  private abortAll(): void {
    for (const controller of this.controllers) controller.abort();
    this.controllers.clear();
    this.inFlight.clear();
  }

  private isFresh(segment: DictationSegment): boolean {
    return this.cleaned.get(segment.id)?.revision === segment.revision;
  }

  private sendable(segment: DictationSegment): boolean {
    const text = splitLeadingScratch(segment.text).rest.trim();
    return text.length > 0 && text.length <= MAX_SEGMENT_CHARS;
  }

  /** Cleaned text of the segments before `id`, as context for the gateway. */
  private previousText(id: string): string {
    const segments = this.segmenter.segments();
    const index = segments.findIndex((segment) => segment.id === id);
    const before = index < 0 ? segments : segments.slice(0, index);
    return this.assemble(before, true).text;
  }

  private assemble(
    segments: readonly DictationSegment[],
    useAi: boolean
  ): Omit<LiveCleanOutcome, "mode"> {
    let text = "";
    let aiSegments = 0;
    let localSegments = 0;
    for (const segment of segments) {
      const { scratch, rest } = splitLeadingScratch(segment.text);
      if (scratch) text = dropLastClause(text);
      const cached =
        useAi && this.isFresh(segment)
          ? this.cleaned.get(segment.id)
          : undefined;
      let piece: string;
      if (cached) {
        // The gateway can hand a segment back unchanged (its safety fallback),
        // so the instant local pass always runs on top: fillers never survive.
        piece = localCleanDictation(cached.text, {
          style: this.context.style,
          sentenceStart: endsSentence(text),
          spokenLists: false,
        });
        aiSegments += 1;
      } else {
        piece = localCleanDictation(rest, {
          style: this.context.style,
          sentenceStart: endsSentence(text),
          afterItem: lastListItem(text),
        });
        if (rest.trim()) localSegments += 1;
      }
      if (piece) text = joinPiece(text, piece);
    }
    return { text, aiSegments, localSegments };
  }
}

/**
 * A piece that starts with a line break (the gateway's way of starting a list,
 * or leaving one) or with a list item goes on a new line; prose after a space.
 */
export function joinPiece(text: string, piece: string): string {
  if (!piece.trim()) return text;
  const own = piece.replace(/^\s*\n/u, "");
  if (!text) return own;
  if (own === piece && !startsListItem(piece)) return `${text} ${piece}`;
  let before = text.trimEnd();
  // A lead-in before a list ends with a colon, as the gateway writes it;
  // one that ends a sentence keeps its mark.
  if (startsListItem(own) && lastListItem(before) === undefined) {
    before = before.replace(/[,،;؛]+$/u, "");
    if (/[\p{L}\p{N}]$/u.test(before)) before += ":";
  }
  return `${before}\n${own}`;
}
