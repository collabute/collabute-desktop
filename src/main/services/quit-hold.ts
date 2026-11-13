/**
 * Holds an app quit until some work settles or a deadline passes. The
 * deadline can be pulled in after the hold began: a system restart started
 * during a normal quit must not wait the full budget.
 */
export class QuitHold {
  private finish: (() => void) | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private deadline = Infinity;

  isHolding(): boolean {
    return this.finish !== null;
  }

  /** Resolves once `work` settles or `budgetMs` passes, whichever is first. */
  hold(work: Promise<unknown>, budgetMs: number): Promise<void> {
    return new Promise((resolve) => {
      const finish = () => {
        if (this.finish !== finish) return;
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        this.finish = null;
        this.deadline = Infinity;
        resolve();
      };
      this.finish = finish;
      this.limit(budgetMs);
      work.then(finish, finish);
    });
  }

  /** Ends a running hold within `budgetMs` from now; never extends it. */
  limit(budgetMs: number): void {
    const finish = this.finish;
    const deadline = Date.now() + budgetMs;
    if (!finish || deadline >= this.deadline) return;
    this.deadline = deadline;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(finish, budgetMs);
  }
}
