/**
 * One short main.log line per dictation start, finish and cancel, so a
 * dictation that went wrong can be traced. Only durations, character
 * counts and the mode: never the words heard or pasted, nor the user's
 * dictionary.
 */
export type DictationLogMode = "dictate" | "agent";

export type DictationLifecycleEvent =
  | { kind: "start"; mode: DictationLogMode }
  | {
      kind: "finish";
      mode: DictationLogMode;
      /** From start to the finish tap (or the commit, when no tap). */
      listenedMs: number;
      heardChars: number;
      /** Characters pasted, saved or sent on; null when not known. */
      outputChars?: number | null;
      /** Where the words went. */
      action: "paste" | "memory" | "agent" | "nothing";
      /** Finish tap to paste, and the clean-up's share of it. */
      stopToDoneMs?: number | null;
      cleanMs?: number | null;
    }
  | {
      kind: "cancel";
      mode: DictationLogMode;
      listenedMs: number;
      /** What ended it, e.g. "discarded", "before the overlay opened". */
      reason: string;
    }
  | {
      kind: "fail";
      mode: DictationLogMode;
      listenedMs: number;
    }
  | {
      /** A live Flow conversation ended; it has no transcript to count. */
      kind: "live-end";
      listenedMs: number;
    };

const ms = (value: number | null | undefined): string =>
  value == null || !Number.isFinite(value)
    ? "?"
    : `${Math.max(0, Math.round(value))} ms`;

export function dictationLifecycleLine(event: DictationLifecycleEvent): string {
  if (event.kind === "live-end") {
    return `[Dictation] Live Flow ended after ${ms(event.listenedMs)}`;
  }
  const mode = `(${event.mode})`;
  switch (event.kind) {
    case "start":
      return `[Dictation] Started ${mode}`;
    case "finish": {
      const parts = [
        `listened ${ms(event.listenedMs)}`,
        `heard ${event.heardChars} chars`,
      ];
      if (event.action === "nothing") parts.push("nothing to paste");
      else if (event.outputChars != null) {
        parts.push(
          `${event.action === "paste" ? "pasted" : event.action === "memory" ? "saved to memory" : "sent to Flow"} ${event.outputChars} chars`
        );
      } else {
        parts.push(event.action === "agent" ? "sent to Flow" : event.action);
      }
      if (event.stopToDoneMs != null) {
        parts.push(`done ${ms(event.stopToDoneMs)} after the finish tap`);
      }
      if (event.cleanMs != null) parts.push(`clean-up ${ms(event.cleanMs)}`);
      return `[Dictation] Finished ${mode}: ${parts.join(", ")}`;
    }
    case "cancel":
      return `[Dictation] Cancelled ${mode} after ${ms(event.listenedMs)}: ${event.reason}`;
    case "fail":
      return `[Dictation] Failed ${mode} after ${ms(event.listenedMs)}`;
  }
}
