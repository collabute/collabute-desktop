import {
  findDictationCorrection,
  type DictationCorrection,
} from "./dictation-learning";
import type { FocusedField, FocusedFieldReader } from "./focused-field";

/** A fix made later than this, or after the field loses focus, isn't learned. */
export const CORRECTION_WINDOW_MS = 60_000;
export const CORRECTION_POLL_MS = 1_000;
/** The paste keystroke lands and the app updates the field. */
export const CORRECTION_SETTLE_MS = 400;

export interface CorrectionWatcherDeps {
  reader: FocusedFieldReader;
  onCorrection: (correction: DictationCorrection) => void;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Watches the field a dictation was pasted into, for a minute or until focus
 * moves, and reports the first spelling fix the user makes to a pasted word.
 * A change only counts once it holds still for a poll, so a word half typed
 * over isn't taken as the fix. The field's text never leaves this process.
 */
export class CorrectionWatcher {
  private run = 0;

  constructor(private readonly deps: CorrectionWatcherDeps) {}

  /** Starts over for a new paste; any earlier watch ends. */
  watch(pasted: string): Promise<void> {
    this.run += 1;
    return this.follow(this.run, pasted);
  }

  stop(): void {
    this.run += 1;
  }

  private async follow(run: number, pasted: string): Promise<void> {
    const { reader } = this.deps;
    const now = this.deps.now ?? Date.now;
    const sleep = this.deps.sleep ?? delay;
    const until = now() + CORRECTION_WINDOW_MS;
    await sleep(CORRECTION_SETTLE_MS);
    if (run !== this.run) return;
    const baseline = await reader.read().catch(() => null);
    if (!baseline) return;
    try {
      // Not the field the text went into (or the app changed it): nothing to watch.
      if (!baseline.value.includes(pasted)) return;
      let last = baseline.value;
      while (run === this.run && now() < until) {
        await sleep(CORRECTION_POLL_MS);
        if (run !== this.run) return;
        const field: FocusedField | null = await reader.read().catch(() => null);
        if (!field) return;
        const same = reader.sameField(baseline, field);
        reader.release(field);
        if (!same) return;
        const settled = field.value === last;
        last = field.value;
        if (!settled || field.value === baseline.value) continue;
        const correction = findDictationCorrection(
          pasted,
          baseline.value,
          field.value
        );
        if (correction && run === this.run) {
          this.run += 1;
          this.deps.onCorrection(correction);
          return;
        }
      }
    } finally {
      reader.release(baseline);
    }
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
