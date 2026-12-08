/**
 * When each line the user says in Flow Live started. An approval counts
 * only lines that start after Flow finished asking (or after the user cut
 * in), so the line that cut in never answers the question.
 *
 * Speech starts and transcripts pair by the server's item id, so a cough
 * (speech with an empty transcript) never lends its start to the next
 * line. A cut-in has no id yet: it goes to the next speech that starts.
 */
export class LineStarts {
  private readonly byItem = new Map<string, number>();
  private unpaired: number | null = null;

  /** Speech began: the server heard it (with its item id), or the user cut in (none). */
  began(now: number, itemId = ""): void {
    if (!itemId) {
      if (this.unpaired === null) this.unpaired = now;
      return;
    }
    if (!this.byItem.has(itemId)) {
      this.byItem.set(itemId, Math.min(this.unpaired ?? now, now));
      this.unpaired = null;
    }
    // Keep only the last few lines in flight.
    while (this.byItem.size > 20) {
      const oldest = this.byItem.keys().next().value;
      if (oldest === undefined) break;
      this.byItem.delete(oldest);
    }
  }

  /**
   * A line's transcript is done: when it started. Paired by item id; if the
   * ids don't match (or the transcript has none), the oldest start still
   * waiting, and only with none at all, now. An older start only makes a
   * line count less, never more.
   */
  finished(now: number, itemId = ""): number {
    const paired = itemId ? this.byItem.get(itemId) : undefined;
    if (paired !== undefined) {
      this.byItem.delete(itemId);
      return paired;
    }
    if (this.unpaired !== null) {
      const at = this.unpaired;
      this.unpaired = null;
      return at;
    }
    const oldest = this.byItem.entries().next().value;
    if (oldest) {
      this.byItem.delete(oldest[0]);
      return oldest[1];
    }
    return now;
  }

  /** The speech had no words (a cough, a noise): forget when it started. */
  discard(itemId = ""): void {
    if (itemId) this.byItem.delete(itemId);
    else this.unpaired = null;
  }

  reset(): void {
    this.byItem.clear();
    this.unpaired = null;
  }
}
