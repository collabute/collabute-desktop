import type {
  LiveCue,
  LiveCueViewState,
  LiveMomentsRequest,
  LiveMomentsResponse,
  RecordingState,
  TranscriptSegment,
} from "../../../shared/types";
import {
  buildMomentsWindow,
  countWords,
  deriveLiveHealthCodes,
  enqueueLiveCue,
  freshMoments,
  healthCueFromCode,
  LIVE_CUE_STALE_MS,
  liveCueNoteLines,
  LIVE_MOMENTS_SHOWN_CAP,
  LIVE_RECAP_EMPTY,
  LIVE_RECAP_FAILED,
  LIVE_RECAP_MIN_ELAPSED_S,
  LIVE_RECAP_TITLE,
  LIVE_RECAP_WINDOW_CHARS,
  LIVE_RECAP_WINDOW_MS,
  liveCueShowMs,
  liveCueViewKey,
  momentCueFromMoment,
  shouldPreempt,
  shouldReviewMoments,
  toLiveMomentsLine,
} from "../../../shared/lib/live-cues";

/** Moments shown per review, at most. */
const MOMENTS_PER_REVIEW = 2;
/** Final lines kept for windows and recaps. */
const ENTRY_CAP = 240;

export interface LiveCueEngineSession {
  meetingId: string;
  scheduledEnd: string | null;
  recordingStartedAt: number;
}

export interface LiveCueEngineDeps {
  /** POST /api/ai/live-moments; null when it failed or isn't available. */
  fetchMoments: (
    request: LiveMomentsRequest
  ) => Promise<LiveMomentsResponse | null>;
  /** Latest live names by speaker label for the meeting being recorded. */
  getSpeakerNames?: () => Record<string, string> | undefined;
  now?: () => number;
  setTimeoutFn?: (callback: () => void, delay: number) => unknown;
  clearTimeoutFn?: (id: unknown) => void;
}

interface Entry {
  segment: TranscriptSegment;
  receivedAt: number;
  reviewed: boolean;
}

export class LiveCueEngine {
  private session: LiveCueEngineSession | null = null;
  /** Bumped on every start/stop so late answers from an old session drop. */
  private sessionToken = 0;
  private queue: LiveCue[] = [];
  private current: LiveCue | null = null;
  private readonly seenIds = new Set<string>();
  /** Cues already written to notes: never offered again. */
  private readonly savedIds = new Set<string>();
  private readonly queuedAt = new Map<string, number>();
  private entries: Entry[] = [];
  private shownTitles: string[] = [];
  private recentMoments: Array<{ title: string; at: number }> = [];
  private reviewInFlight = false;
  private lastReviewAt: number | null = null;
  private lastSpeechAt: number | null = null;
  private recapSeq = 0;
  private elapsedSeconds = 0;
  private paused = false;
  private collapseTimer: unknown = null;
  private collapseHeld = false;
  private lastViewKey: string | null = null;
  private readonly listeners = new Set<(state: LiveCueViewState) => void>();
  private readonly now: () => number;
  private readonly setTimeoutFn: (callback: () => void, delay: number) => unknown;
  private readonly clearTimeoutFn: (id: unknown) => void;

  constructor(private readonly deps: LiveCueEngineDeps) {
    this.now = deps.now ?? Date.now;
    this.setTimeoutFn =
      deps.setTimeoutFn ?? ((callback, delay) => setTimeout(callback, delay));
    this.clearTimeoutFn =
      deps.clearTimeoutFn ??
      ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
  }

  onChange(listener: (state: LiveCueViewState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getViewState(): LiveCueViewState {
    return {
      cue: this.current,
      canRequestCatchUp: this.canRequestCatchUp(),
      edge: "bottom",
    };
  }

  isActive(): boolean {
    return this.session !== null;
  }

  start(session: LiveCueEngineSession): void {
    this.stop();
    this.session = session;
    this.emit();
  }

  stop(): void {
    this.clearCollapseTimer();
    this.sessionToken += 1;
    this.session = null;
    this.queue = [];
    this.current = null;
    this.seenIds.clear();
    this.savedIds.clear();
    this.queuedAt.clear();
    this.entries = [];
    this.shownTitles = [];
    this.recentMoments = [];
    this.reviewInFlight = false;
    this.lastReviewAt = null;
    this.lastSpeechAt = null;
    this.recapSeq = 0;
    this.elapsedSeconds = 0;
    this.paused = false;
    this.collapseHeld = false;
    this.lastViewKey = null;
    this.emit();
  }

  ingestRecordingState(state: RecordingState): void {
    this.elapsedSeconds = state.elapsedSeconds;
    this.paused = state.status === "paused" || state.isPaused;
    if (!this.session) return;

    for (const code of deriveLiveHealthCodes({
      now: this.now(),
      recordingStartedAt: this.session.recordingStartedAt,
      lastMicSpeechAt: state.lastMicSpeechAt,
      lastSystemSpeechAt: state.lastSystemSpeechAt,
      mode: state.mode,
      scheduledEnd: state.scheduledEnd ?? this.session.scheduledEnd,
    })) {
      this.enqueue(healthCueFromCode(code));
    }

    // Recording state ticks every second, which also catches the pause
    // after a short remark.
    this.maybeReview();
    this.emit();
  }

  ingestTranscript(segment: TranscriptSegment): void {
    // Only settled lines count. Interim words arrive several times a second.
    if (!segment.isFinal) return;
    const index = this.entries.findIndex(
      (entry) => entry.segment.id === segment.id
    );
    if (!segment.text.trim()) {
      if (index !== -1) this.entries.splice(index, 1);
      return;
    }
    const now = this.now();
    this.lastSpeechAt = now;
    if (index === -1) {
      this.entries.push({ segment, receivedAt: now, reviewed: false });
      if (this.entries.length > ENTRY_CAP) {
        this.entries.splice(0, this.entries.length - ENTRY_CAP);
      }
    } else {
      // A corrected line keeps its reviewed state: re-marking it would send
      // every later line as new again.
      this.entries[index] = { ...this.entries[index], segment };
    }
    this.maybeReview();
  }

  setCollapseHeld(held: boolean): void {
    if (this.collapseHeld === held) return;
    this.collapseHeld = held;
    if (held) {
      this.clearCollapseTimer();
      return;
    }
    this.armCollapseTimer();
  }

  dismissCurrent(): LiveCueViewState {
    if (this.current) {
      this.seenIds.add(this.current.id);
    }
    this.promoteNext();
    this.emit();
    return this.getViewState();
  }

  /** What the current cue's Save button writes to the meeting notes. */
  /**
   * Claims the cue the user clicked Save on. Null when that cue is no longer
   * the one on screen or was saved already, so a click never writes another
   * cue or the same bullet twice. Call releaseSave if the write fails.
   */
  claimSave(
    cueId: string,
    label?: string | null
  ): { meetingId: string; lines: string[] } | null {
    if (!this.session || !this.current || this.current.id !== cueId) return null;
    if (this.savedIds.has(cueId)) return null;
    const lines = liveCueNoteLines(this.current, label);
    if (lines.length === 0) return null;
    this.savedIds.add(cueId);
    return { meetingId: this.session.meetingId, lines };
  }

  releaseSave(cueId: string): void {
    this.savedIds.delete(cueId);
  }

  /** "What did I miss": a short recap of the last few minutes. */
  requestCatchUp(): LiveCueViewState {
    if (!this.session) return this.getViewState();
    this.recapSeq += 1;
    const id = `recap:${this.recapSeq}`;
    const cue: LiveCue = {
      id,
      kind: "recap",
      title: LIVE_RECAP_TITLE,
      lines: [],
      pending: true,
    };
    this.queue = this.queue.filter((queued) => queued.kind !== "recap");
    this.showNow(cue);
    this.emit();
    void this.loadRecap(id);
    return this.getViewState();
  }

  private canRequestCatchUp(): boolean {
    if (!this.session) return false;
    if (this.elapsedSeconds < LIVE_RECAP_MIN_ELAPSED_S) return false;
    if (this.current?.kind === "recap" && this.current.pending) return false;
    return this.entries.length > 0;
  }

  private async loadRecap(id: string): Promise<void> {
    const session = this.session;
    if (!session) return;
    const token = this.sessionToken;
    const now = this.now();
    const since = now - LIVE_RECAP_WINDOW_MS;
    const recent = this.entries.filter((entry) => entry.receivedAt >= since);
    const { window } = buildMomentsWindow({
      items: recent.map((entry) => entry.segment),
      textOf: (segment) => segment.text,
      isReviewed: () => true,
      maxLines: 150,
      maxChars: LIVE_RECAP_WINDOW_CHARS,
    });

    let lines: string[] | null = [];
    if (window.length > 0) {
      const names = this.deps.getSpeakerNames?.();
      lines = await this.safeFetch({
        meetingId: session.meetingId,
        mode: "recap",
        lines: window.map((segment) => toLiveMomentsLine(segment, names)),
      }).then((response) => (response ? response.recap : null));
    }
    if (token !== this.sessionToken || this.current?.id !== id) return;

    const cleaned = (lines ?? [])
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 3);
    let finalLines: string[];
    if (lines === null) {
      finalLines = [LIVE_RECAP_FAILED];
    } else if (cleaned.length > 0) {
      finalLines = cleaned;
    } else {
      const moments = this.recentMoments
        .filter((moment) => moment.at >= since)
        .slice(-3)
        .map((moment) => moment.title);
      finalLines = moments.length > 0 ? moments : [LIVE_RECAP_EMPTY];
    }
    this.current = { ...this.current, lines: finalLines, pending: false };
    this.armCollapseTimer();
    this.emit();
  }

  private maybeReview(): void {
    const session = this.session;
    if (!session || this.reviewInFlight || this.paused) return;
    const fresh = this.entries.filter((entry) => !entry.reviewed);
    const newWords = fresh.reduce(
      (sum, entry) => sum + countWords(entry.segment.text),
      0
    );
    const now = this.now();
    if (
      !shouldReviewMoments({
        now,
        newWords,
        lastRequestAt: this.lastReviewAt,
        lastSpeechAt: this.lastSpeechAt,
      })
    ) {
      return;
    }

    const { window, newFrom } = buildMomentsWindow({
      items: this.entries,
      textOf: (entry) => entry.segment.text,
      isReviewed: (entry) => entry.reviewed,
    });
    // Lines too old to fit the window are skipped, not reviewed later.
    for (const entry of fresh) entry.reviewed = true;
    if (newFrom >= window.length) return;

    const sent = window.slice(newFrom);
    const names = this.deps.getSpeakerNames?.();
    const token = this.sessionToken;
    this.reviewInFlight = true;
    this.lastReviewAt = now;
    void this.safeFetch({
      meetingId: session.meetingId,
      mode: "moments",
      lines: window.map((entry) => toLiveMomentsLine(entry.segment, names)),
      newFrom,
      alreadyShown: this.shownTitles.slice(-LIVE_MOMENTS_SHOWN_CAP),
    }).then((response) => {
      if (token !== this.sessionToken) return;
      this.reviewInFlight = false;
      if (!response) {
        // Try these lines again on the next review.
        for (const entry of sent) entry.reviewed = false;
        return;
      }
      const moments = freshMoments(response.moments ?? [], this.shownTitles)
        .slice(0, MOMENTS_PER_REVIEW);
      const at = this.now();
      for (const moment of moments) {
        const cue = momentCueFromMoment(moment);
        this.shownTitles.push(cue.title);
        this.recentMoments.push({ title: cue.title, at });
        this.enqueue(cue);
      }
      if (this.recentMoments.length > 20) {
        this.recentMoments = this.recentMoments.slice(-20);
      }
      this.emit();
    });
  }

  private async safeFetch(
    request: LiveMomentsRequest
  ): Promise<LiveMomentsResponse | null> {
    try {
      return await this.deps.fetchMoments(request);
    } catch (error) {
      console.warn("[LiveCueEngine] Live moments request failed:", error);
      return null;
    }
  }

  private showNow(cue: LiveCue): void {
    const displaced = this.current;
    this.clearCollapseTimer();
    if (
      displaced &&
      displaced.kind !== "recap" &&
      !this.savedIds.has(displaced.id)
    ) {
      this.queue = enqueueLiveCue(
        this.queue.filter((item) => item.id !== displaced.id),
        cue,
        displaced,
        new Set()
      ).queue;
    }
    this.current = cue;
    this.seenIds.add(cue.id);
    this.armCollapseTimer();
  }

  private enqueue(cue: LiveCue): void {
    if (this.seenIds.has(cue.id)) return;
    if (this.current && shouldPreempt(this.current, cue)) {
      this.showNow(cue);
      this.emit();
      return;
    }

    if (!this.current) {
      this.current = cue;
      this.seenIds.add(cue.id);
      this.armCollapseTimer();
      this.emit();
      return;
    }

    const queued = enqueueLiveCue(this.queue, this.current, cue, this.seenIds);
    this.queue = queued.queue;
    if (queued.accepted) {
      this.queuedAt.set(cue.id, this.now());
      for (const id of [...this.queuedAt.keys()]) {
        if (!this.queue.some((item) => item.id === id)) this.queuedAt.delete(id);
      }
      this.emit();
    }
  }

  private promoteNext(): void {
    this.clearCollapseTimer();
    const now = this.now();
    let next: LiveCue | undefined;
    while (this.queue.length > 0) {
      const candidate = this.queue.shift() as LiveCue;
      const at = this.queuedAt.get(candidate.id);
      this.queuedAt.delete(candidate.id);
      if (this.isStale(candidate, at, now)) continue;
      next = candidate;
      break;
    }
    this.current = next ?? null;
    if (this.current) {
      this.seenIds.add(this.current.id);
      this.armCollapseTimer();
    }
  }

  /** A queued cue that is no longer news, or no longer true. */
  private isStale(cue: LiveCue, queuedAt: number | undefined, now: number): boolean {
    if (this.savedIds.has(cue.id)) return true;
    if (cue.kind === "recap") return false;
    if (cue.healthCode === "calendar_ending") {
      const end = this.session?.scheduledEnd
        ? new Date(this.session.scheduledEnd).getTime()
        : Number.NaN;
      if (Number.isFinite(end) && now >= end) return true;
    }
    return queuedAt !== undefined && now - queuedAt > LIVE_CUE_STALE_MS;
  }

  private armCollapseTimer(): void {
    this.clearCollapseTimer();
    if (!this.current || this.current.pending || this.collapseHeld) {
      return;
    }
    this.collapseTimer = this.setTimeoutFn(() => {
      this.collapseTimer = null;
      this.dismissCurrent();
    }, liveCueShowMs(this.current));
  }

  private clearCollapseTimer(): void {
    if (this.collapseTimer !== null) {
      this.clearTimeoutFn(this.collapseTimer);
      this.collapseTimer = null;
    }
  }

  private emit(): void {
    const state = this.getViewState();
    const key = liveCueViewKey(state);
    if (key === this.lastViewKey) return;
    this.lastViewKey = key;
    for (const listener of this.listeners) {
      listener(state);
    }
  }
}
