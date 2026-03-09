/**
 * Registry to track timers and ensure proper cleanup
 * Prevents memory leaks by tracking all setInterval/setTimeout calls
 */
export class TimerRegistry {
  private intervals: Set<NodeJS.Timeout> = new Set();
  private timeouts: Set<NodeJS.Timeout> = new Set();

  /**
   * Register and track a setInterval call
   */
  setInterval(
    callback: () => void,
    delay?: number,
    ...args: unknown[]
  ): NodeJS.Timeout {
    // In Node.js, setInterval returns NodeJS.Timeout, but TypeScript may infer number
    // Cast through unknown to handle type compatibility
    const id = setInterval(
      callback,
      delay,
      ...args
    ) as unknown as NodeJS.Timeout;
    this.intervals.add(id);
    return id;
  }

  /**
   * Register and track a setTimeout call
   */
  setTimeout(
    callback: () => void,
    delay?: number,
    ...args: unknown[]
  ): NodeJS.Timeout {
    // In Node.js, setTimeout returns NodeJS.Timeout, but TypeScript may infer number
    // Cast through unknown to handle type compatibility
    const id = setTimeout(
      callback,
      delay,
      ...args
    ) as unknown as NodeJS.Timeout;
    this.timeouts.add(id);
    return id;
  }

  /**
   * Clear a tracked interval
   */
  clearInterval(id: NodeJS.Timeout | undefined): void {
    if (id) {
      clearInterval(id);
      this.intervals.delete(id);
    }
  }

  /**
   * Clear a tracked timeout
   */
  clearTimeout(id: NodeJS.Timeout | undefined): void {
    if (id) {
      clearTimeout(id);
      this.timeouts.delete(id);
    }
  }

  /**
   * Clear all tracked intervals
   */
  clearAllIntervals(): void {
    for (const id of this.intervals) {
      clearInterval(id);
    }
    this.intervals.clear();
  }

  /**
   * Clear all tracked timeouts
   */
  clearAllTimeouts(): void {
    for (const id of this.timeouts) {
      clearTimeout(id);
    }
    this.timeouts.clear();
  }

  /**
   * Clear all tracked timers
   */
  clearAll(): void {
    this.clearAllIntervals();
    this.clearAllTimeouts();
  }

  /**
   * Get count of active intervals
   */
  getIntervalCount(): number {
    return this.intervals.size;
  }

  /**
   * Get count of active timeouts
   */
  getTimeoutCount(): number {
    return this.timeouts.size;
  }
}

// Singleton instance
export const timerRegistry = new TimerRegistry();
