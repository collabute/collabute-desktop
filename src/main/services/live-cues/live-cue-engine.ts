import type {
  DetectedAction,
  LiveCue,
  LiveCueViewState,
  RecordingState,
  TranscriptSegment,
} from "../../../shared/types";
import {
  buildLateJoinLines,
  captureCueFromAction,
  deriveLiveHealthCodes,
  enqueueLiveCue,
  enrichLiveCueFootnote,
  findAttachedCoachAction,
  healthCueFromCode,
  isQuestionText,
  LIVE_CUE_ACTION_POLL_MS,
  LIVE_CUE_ACTION_VERBS,
  LIVE_CUE_AUTO_COLLAPSE_MS,
  liveCueViewKey,
  canRequestLateJoin,
  passesCoachEligibility,
  selectLiveCaptureActions,
  shouldAutoLateJoin,
  shouldPreempt,
} from "../../../shared/lib/live-cues";
export type CoachJudge = (text: string, meetingId: string) => Promise<boolean>;

export interface LiveCueMemoryAttendee {
  email: string;
  displayName?: string | null;
}

export interface LiveCueEngineSession {
  meetingId: string;
  attendees: LiveCueMemoryAttendee[];
  isOneOnOne: boolean;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  recordingStartedAt: number;
}

export interface LiveCueEngineDeps {
  listActions: (meetingId: string) => Promise<DetectedAction[]>;
  /** Latest live names by speaker label for the meeting being recorded. */
  getSpeakerNames?: () => Record<string, string> | undefined;
  judgeCoach?: CoachJudge;
  now?: () => number;
  setTimeoutFn?: (callback: () => void, delay: number) => unknown;
  clearTimeoutFn?: (id: unknown) => void;
}

export class LiveCueEngine {
  private session: LiveCueEngineSession | null = null;
  private queue: LiveCue[] = [];
  private current: LiveCue | null = null;
  private seenIds = new Set<string>();
  private segments: TranscriptSegment[] = [];
  private actions: DetectedAction[] = [];
  private feedback: LiveCueViewState["feedback"] = null;
  private autoLateJoinShown = false;
  private catchUpSeq = 0;
  private elapsedSeconds = 0;
  private lastMicSpeechAt: number | null = null;
  private lastSystemSpeechAt: number | null = null;
  private mode: RecordingState["mode"] = null;
  private hasHeardSpeech = false;
  private pollTimer: unknown = null;
  private collapseTimer: unknown = null;
  private collapseHeld = false;
  private lastViewKey: string | null = null;
  private readonly coachJudgments = new Set<string>();
  private readonly listeners = new Set<(state: LiveCueViewState) => void>();
  private readonly now: () => number;
  private readonly setTimeoutFn: (callback: () => void, delay: number) => unknown;
  private readonly clearTimeoutFn: (id: unknown) => void;

  constructor(private readonly deps: LiveCueEngineDeps) {
    this.now = deps.now ?? Date.now;
    this.setTimeoutFn = deps.setTimeoutFn ?? ((callback, delay) => setTimeout(callback, delay));
    this.clearTimeoutFn =
      deps.clearTimeoutFn ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
  }

  onChange(listener: (state: LiveCueViewState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getViewState(): LiveCueViewState {
    return {
      cue: this.current,
      canRequestCatchUp: canRequestLateJoin(this.elapsedSeconds),
      feedback: this.feedback,
      edge: "bottom",
    };
  }

  getCurrentAction(): DetectedAction | null {
    return this.current?.action ?? null;
  }

  isActive(): boolean {
    return this.session !== null;
  }

  start(session: LiveCueEngineSession): void {
    this.stop();
    this.session = session;
    this.schedulePoll();
    this.considerLateJoin();
    this.emit();
  }

  stop(): void {
    this.clearPoll();
    this.clearCollapseTimer();
    this.session = null;
    this.queue = [];
    this.current = null;
    this.seenIds.clear();
    this.segments = [];
    this.actions = [];
    this.feedback = null;
    this.autoLateJoinShown = false;
    this.catchUpSeq = 0;
    this.elapsedSeconds = 0;
    this.lastMicSpeechAt = null;
    this.lastSystemSpeechAt = null;
    this.mode = null;
    this.hasHeardSpeech = false;
    this.collapseHeld = false;
    this.lastViewKey = null;
    this.coachJudgments.clear();
    this.emit();
  }

  ingestRecordingState(state: RecordingState): void {
    this.elapsedSeconds = state.elapsedSeconds;
    this.lastMicSpeechAt = state.lastMicSpeechAt;
    this.lastSystemSpeechAt = state.lastSystemSpeechAt;
    this.mode = state.mode;
    this.hasHeardSpeech =
      state.lastMicSpeechAt !== null || state.lastSystemSpeechAt !== null;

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

    this.considerLateJoin();
    this.emit();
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

  ingestTranscript(segment: TranscriptSegment): void {
    this.upsertSegment(segment);
    if (!this.session) return;

    if (
      !passesCoachEligibility({
        segment,
        now: this.now(),
        lastMicSpeechAt: this.lastMicSpeechAt,
        isOneOnOne: this.session.isOneOnOne,
        mode: this.mode,
      })
    ) {
      return;
    }

    void this.considerCoach(segment);
  }

  private async considerCoach(segment: TranscriptSegment): Promise<void> {
    if (this.coachJudgments.has(segment.id)) return;
    this.coachJudgments.add(segment.id);

    const meetingId = this.session?.meetingId;
    if (!meetingId) return;

    const offer = this.deps.judgeCoach
      ? await this.deps.judgeCoach(segment.text, meetingId)
      : isQuestionText(segment.text);
    if (!offer || !this.session) return;

    const attached = findAttachedCoachAction(segment, this.actions);
    this.enqueue({
      id: `coach:${segment.id}`,
      kind: "coach",
      title: segment.text.trim(),
      quote: null,
      footnote: this.footnoteFor(segment.text, segment.text),
      verb: attached ? LIVE_CUE_ACTION_VERBS[attached.proposal.kind] : null,
      action: attached,
      holdsUntilAction: Boolean(attached),
    });
  }

  ingestActions(actions: DetectedAction[]): void {
    this.actions = actions;
    for (const action of selectLiveCaptureActions(actions)) {
      this.enqueue(
        captureCueFromAction(
          action,
          this.footnoteFor(action.proposal.title, action.span.quote)
        )
      );
    }
  }

  dismissCurrent(): LiveCueViewState {
    if (this.current) {
      this.seenIds.add(this.current.id);
    }
    this.feedback = null;
    this.promoteNext();
    this.emit();
    return this.getViewState();
  }

  requestCatchUp(): LiveCueViewState {
    this.catchUpSeq += 1;
    const cue = this.buildLateJoinCue(`late_join:request:${this.catchUpSeq}`);
    // One catch-up card at a time: asking again refreshes the one on screen
    // instead of queueing a duplicate behind it.
    this.queue = this.queue.filter((queued) => queued.kind !== "late_join");
    if (this.current?.kind === "late_join") {
      this.seenIds.add(cue.id);
      this.current = cue;
      this.armCollapseTimer();
    } else {
      this.enqueue(cue);
    }
    this.emit();
    return this.getViewState();
  }

  setFeedback(feedback: LiveCueViewState["feedback"]): void {
    this.feedback = feedback;
    this.emit();
  }

  private considerLateJoin(): void {
    if (!this.session) return;
    if (
      !shouldAutoLateJoin({
        now: this.now(),
        recordingStartedAt: this.session.recordingStartedAt,
        scheduledStart: this.session.scheduledStart,
        elapsedSeconds: this.elapsedSeconds,
        hasHeardSpeech: this.hasHeardSpeech,
        alreadyAuto: this.autoLateJoinShown,
      })
    ) {
      return;
    }
    this.autoLateJoinShown = true;
    this.enqueue(this.buildLateJoinCue("late_join:auto"));
  }

  private buildLateJoinCue(id: string): LiveCue {
    return {
      id,
      kind: "late_join",
      title: "What you missed",
      lines: buildLateJoinLines({
        segments: this.segments,
        actions: this.actions,
        speakerNames: this.deps.getSpeakerNames?.(),
      }),
      holdsUntilAction: false,
    };
  }

  private enqueue(cue: LiveCue): void {
    if (this.current && shouldPreempt(this.current, cue)) {
      if (this.seenIds.has(cue.id)) return;
      const displaced = this.current;
      this.clearCollapseTimer();
      this.queue = enqueueLiveCue(
        this.queue.filter((item) => item.id !== displaced.id),
        cue,
        displaced,
        new Set()
      ).queue;
      this.current = cue;
      this.seenIds.add(cue.id);
      this.armCollapseTimer();
      this.emit();
      return;
    }

    if (!this.current) {
      if (this.seenIds.has(cue.id)) return;
      this.current = cue;
      this.seenIds.add(cue.id);
      this.armCollapseTimer();
      this.emit();
      return;
    }

    const queued = enqueueLiveCue(this.queue, this.current, cue, this.seenIds);
    this.queue = queued.queue;
    if (queued.accepted) {
      this.emit();
    }
  }

  private promoteNext(): void {
    this.clearCollapseTimer();
    const [next, ...rest] = this.queue;
    this.queue = rest;
    this.current = next ?? null;
    if (this.current) {
      this.seenIds.add(this.current.id);
      this.armCollapseTimer();
    }
  }

  private armCollapseTimer(): void {
    this.clearCollapseTimer();
    if (!this.current || this.current.holdsUntilAction || this.collapseHeld) {
      return;
    }
    this.collapseTimer = this.setTimeoutFn(() => {
      this.dismissCurrent();
    }, LIVE_CUE_AUTO_COLLAPSE_MS);
  }

  private schedulePoll(): void {
    this.clearPoll();
    const tick = () => {
      void this.pollActions();
      this.pollTimer = this.setTimeoutFn(tick, LIVE_CUE_ACTION_POLL_MS);
    };
    this.pollTimer = this.setTimeoutFn(tick, 0);
  }

  private async pollActions(): Promise<void> {
    if (!this.session) return;
    try {
      const actions = await this.deps.listActions(this.session.meetingId);
      this.ingestActions(actions);
    } catch (error) {
      console.warn("[LiveCueEngine] Action poll failed:", error);
    }
  }

  private upsertSegment(segment: TranscriptSegment): void {
    // Cues read settled lines only. Interim words arrive several times a
    // second and would push real lines out of the window.
    if (!segment.isFinal) return;
    const index = this.segments.findIndex((item) => item.id === segment.id);
    if (!segment.text.trim()) {
      if (index !== -1) {
        this.segments = this.segments.filter((_, i) => i !== index);
      }
      return;
    }
    if (index === -1) {
      this.segments = [...this.segments, segment].slice(-80);
      return;
    }
    const next = [...this.segments];
    next[index] = segment;
    this.segments = next;
  }

  private footnoteFor(title: string, quote?: string | null): string | null {
    if (!this.session) return null;
    return enrichLiveCueFootnote({
      title,
      quote,
      attendees: this.session.attendees,
    });
  }

  private clearPoll(): void {
    if (this.pollTimer !== null) {
      this.clearTimeoutFn(this.pollTimer);
      this.pollTimer = null;
    }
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
