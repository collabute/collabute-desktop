/**
 * Reference-counted change monitor for permission state. Kept free of
 * Electron imports so it can be unit tested.
 *
 * - `start()` / `stop()` are reference-counted: the poll runs while at least
 *   one caller holds a reference.
 * - `checkNow()` runs one check. The returned promise settles after a check
 *   that *started* after the call: if a check is already in flight, one
 *   follow-up check is queued (shared by every caller that arrives meanwhile),
 *   so a change made just before the call is never missed.
 * - The first check only records a baseline; later checks call `onChange`
 *   when `hasChanged(previous, current)` is true. Take the baseline early
 *   (e.g. at app start) so later checks compare against launch-time state.
 * - `checkAfter(action)` runs `action` and then a check, so the result of e.g.
 *   a permission prompt is broadcast right away.
 */
export class PermissionMonitor<TState> {
  private interval: ReturnType<typeof setInterval> | null = null;
  private refCount = 0;
  private pendingCheck: Promise<void> | null = null;
  private followUpCheck: Promise<void> | null = null;
  private lastState: TState | null = null;

  constructor(
    private readonly options: {
      check: () => Promise<TState>;
      hasChanged: (previous: TState, current: TState) => boolean;
      onChange: (state: TState) => void;
      intervalMs: number;
      /**
       * Take the baseline as soon as this resolves (e.g. `app.whenReady()`),
       * instead of on the first `checkNow()`.
       */
      baselineWhen?: Promise<unknown>;
    }
  ) {
    void options.baselineWhen?.then(() => this.checkNow());
  }

  start(): void {
    this.refCount += 1;
    if (this.interval) return;
    this.interval = setInterval(() => {
      void this.checkNow();
    }, this.options.intervalMs);
  }

  stop(): void {
    if (this.refCount === 0) return;
    this.refCount -= 1;
    if (this.refCount === 0 && this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  isPolling(): boolean {
    return this.interval !== null;
  }

  checkNow(): Promise<void> {
    if (!this.pendingCheck) {
      return this.runCheck();
    }
    // A check is in flight but may have read state before this call; queue
    // one follow-up check after it.
    if (!this.followUpCheck) {
      this.followUpCheck = this.pendingCheck.then(() => {
        this.followUpCheck = null;
        return this.runCheck();
      });
    }
    return this.followUpCheck;
  }

  /** Run `action`, then a check (whether `action` resolved or threw). */
  async checkAfter<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } finally {
      await this.checkNow();
    }
  }

  private runCheck(): Promise<void> {
    const check: Promise<void> = Promise.resolve()
      .then(() => this.options.check())
      .then((current) => {
        const previous = this.lastState;
        this.lastState = current;
        if (previous !== null && this.options.hasChanged(previous, current)) {
          this.options.onChange(current);
        }
      })
      .catch((error: unknown) => {
        console.error("[Permissions] Failed to check for changes:", error);
      })
      .finally(() => {
        if (this.pendingCheck === check) this.pendingCheck = null;
      });
    this.pendingCheck = check;
    return check;
  }
}
