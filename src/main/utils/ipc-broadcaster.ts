import { BrowserWindow } from "electron";
import { timerRegistry } from "./timer-registry";

/**
 * Utility for optimized IPC broadcasting with batching and debouncing
 * Maintains exact same message format - batching is transparent to renderer
 */
export class IpcBroadcaster {
  private pendingMessages: Map<string, unknown[]> = new Map();
  private debounceTimers: Map<string, NodeJS.Timeout> = new Map();
  private batchTimer: NodeJS.Timeout | null = null;

  /**
   * Broadcast to all windows immediately
   * Note: We don't check isVisible() here because critical state updates
   * (like recording timer) should be sent even when window is hidden/minimized
   */
  broadcast(channel: string, ...args: unknown[]): void {
    const windows = BrowserWindow.getAllWindows();
    windows.forEach((win) => {
      if (win && !win.isDestroyed()) {
        try {
          win.webContents.send(channel, ...args);
        } catch (error) {
          // Window might be closing, ignore send errors
          console.warn(`[IpcBroadcaster] Failed to send to window: ${error}`);
        }
      }
    });
  }

  /**
   * Broadcast with debouncing (for frequent updates like audio level)
   */
  broadcastDebounced(
    channel: string,
    delay: number,
    ...args: unknown[]
  ): void {
    const existingTimer = this.debounceTimers.get(channel);
    if (existingTimer) {
      timerRegistry.clearTimeout(existingTimer);
    }

    const timer = timerRegistry.setTimeout(() => {
      this.broadcast(channel, ...args);
      this.debounceTimers.delete(channel);
    }, delay);

    this.debounceTimers.set(channel, timer);
  }

  /**
   * Batch multiple broadcasts together (for related updates)
   */
  broadcastBatched(channel: string, ...args: unknown[]): void {
    if (!this.pendingMessages.has(channel)) {
      this.pendingMessages.set(channel, []);
    }
    this.pendingMessages.get(channel)!.push(args);

    // Flush batches on next idle callback or after 16ms (one frame)
    if (!this.batchTimer) {
      this.batchTimer = timerRegistry.setTimeout(() => {
        this.flushBatches();
      }, 16);
    }
  }

  /**
   * Flush all pending batched messages
   */
  private flushBatches(): void {
    if (this.batchTimer) {
      timerRegistry.clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }

    const windows = BrowserWindow.getAllWindows();
    const visibleWindows = windows.filter(
      (win) => win && !win.isDestroyed() && win.isVisible(),
    );

    if (visibleWindows.length === 0) {
      this.pendingMessages.clear();
      return;
    }

    // Send all batched messages
    for (const [channel, messages] of this.pendingMessages) {
      for (const args of messages) {
        visibleWindows.forEach((win) => {
          // Type assertion: args is unknown[] but we know it's safe to spread
          win.webContents.send(channel, ...(args as unknown[]));
        });
      }
    }

    this.pendingMessages.clear();
  }

  /**
   * Clear all pending broadcasts and timers
   */
  cleanup(): void {
    // Clear debounce timers
    for (const timer of this.debounceTimers.values()) {
      timerRegistry.clearTimeout(timer);
    }
    this.debounceTimers.clear();

    // Flush and clear batches
    if (this.batchTimer) {
      timerRegistry.clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }
    this.flushBatches();
    this.pendingMessages.clear();
  }
}

// Singleton instance
export const ipcBroadcaster = new IpcBroadcaster();
