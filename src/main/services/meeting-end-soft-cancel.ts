import { timerRegistry } from "../utils/timer-registry";
import { SOFT_CANCEL_MS } from "./meeting-end-detection";

/**
 * Delays an irreversible meeting stop so the user can cancel.
 * Pure timer/state helper — UI is owned by the main app.
 */
export class MeetingEndSoftCancel {
  private timer: NodeJS.Timeout | null = null;
  private onConfirm: (() => void) | null = null;

  constructor(private readonly delayMs: number = SOFT_CANCEL_MS) {}

  start(onConfirm: () => void): void {
    this.cancel();
    this.onConfirm = onConfirm;
    this.timer = timerRegistry.setTimeout(() => {
      this.timer = null;
      const confirm = this.onConfirm;
      this.onConfirm = null;
      confirm?.();
    }, this.delayMs);
  }

  cancel(): void {
    if (this.timer) {
      timerRegistry.clearTimeout(this.timer);
      this.timer = null;
    }
    this.onConfirm = null;
  }

  isPending(): boolean {
    return this.timer !== null;
  }
}
