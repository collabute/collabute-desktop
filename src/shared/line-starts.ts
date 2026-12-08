/**
 * When each line the user says in Flow Live started. An approval counts
 * only lines that start after Flow finished asking (or after the user cut
 * in), so the line that cut in never answers the question.
 */
export class LineStarts {
  private started: number | null = null;

  /** Speech began (the server heard it, or the user cut in): the line in progress started now, unless it already had. */
  began(now: number): void {
    if (this.started === null) this.started = now;
  }

  /** A line's transcript is done: when it started (now, if no start was seen). */
  finished(now: number): number {
    const at = this.started ?? now;
    this.started = null;
    return at;
  }

  reset(): void {
    this.started = null;
  }
}
