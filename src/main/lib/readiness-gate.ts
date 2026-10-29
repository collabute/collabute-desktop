/**
 * Holds work until every named condition has been marked ready, then runs it
 * in arrival order. Work that arrives after that runs right away. A condition
 * stays ready once marked.
 *
 * Used for deep links that can arrive on a cold start (macOS delivers
 * `open-url` before `ready`), before the session is loaded and before the
 * window that shows the outcome exists.
 */
export interface ReadinessGate<Condition extends string> {
  markReady: (condition: Condition) => void;
  run: (task: () => void) => void;
  isOpen: () => boolean;
}

export function createReadinessGate<Condition extends string>(
  conditions: readonly Condition[]
): ReadinessGate<Condition> {
  const waitingFor = new Set(conditions);
  const queue: Array<() => void> = [];

  const runSafely = (task: () => void) => {
    try {
      task();
    } catch (error) {
      console.error("[ReadinessGate] Queued task failed:", error);
    }
  };

  return {
    markReady(condition) {
      if (!waitingFor.delete(condition) || waitingFor.size > 0) return;
      for (const task of queue.splice(0)) runSafely(task);
    },
    run(task) {
      if (waitingFor.size > 0) {
        queue.push(task);
        return;
      }
      runSafely(task);
    },
    isOpen: () => waitingFor.size === 0,
  };
}
