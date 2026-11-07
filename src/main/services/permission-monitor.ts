/**
 * Reference-counted change monitor for permission state. Kept free of
 * Electron imports so it can be unit tested.
 *
 * - `start()` / `stop()` are reference-counted: the poll runs while at least
 *   one caller holds a reference.
 * - `checkNow()` runs one check (used on window focus). Overlapping checks
 *   share one in-flight call.
 * - The first check only records a baseline; later checks call `onChange`
 *   when `hasChanged(previous, current)` is true.
 */
export class PermissionMonitor<TState> {
  private interval: ReturnType<typeof setInterval> | null = null;
  private refCount = 0;
  private pendingCheck: Promise<void> | null = null;
  private lastState: TState | null = null;

  constructor(
    private readonly options: {
      check: () => Promise<TState>;
      hasChanged: (previous: TState, current: TState) => boolean;
      onChange: (state: TState) => void;
      intervalMs: number;
    }
  ) {}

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
    if (this.pendingCheck) return this.pendingCheck;
    this.pendingCheck = (async () => {
      try {
        const current = await this.options.check();
        const previous = this.lastState;
        this.lastState = current;
        if (previous !== null && this.options.hasChanged(previous, current)) {
          this.options.onChange(current);
        }
      } catch (error) {
        console.error("[Permissions] Failed to check for changes:", error);
      } finally {
        this.pendingCheck = null;
      }
    })();
    return this.pendingCheck;
  }
}
