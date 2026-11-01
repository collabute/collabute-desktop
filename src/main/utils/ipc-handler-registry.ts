import { ipcMain } from "electron";
import type { IpcMainInvokeEvent } from "electron";
import { performance } from "perf_hooks";
import { mainProcessMonitor } from "./performance-monitor";
import { toIpcError } from "./ipc-error";

/**
 * Registry to track IPC handlers and ensure proper cleanup
 * Prevents memory leaks by tracking all registered handlers
 */
export class IpcHandlerRegistry {
  private handlers: Map<string, Set<() => void>> = new Map();
  private windowHandlers: Map<number, Set<string>> = new Map(); // windowId -> channel names

  /**
   * Register an IPC handler with automatic cleanup tracking
   */
  registerHandler<T extends unknown[] = unknown[]>(
    channel: string,
    handler: (event: IpcMainInvokeEvent, ...args: T) => unknown
  ): void {
    // Remove existing handler if any
    this.removeHandler(channel);

    // Wrap handler to track window association and performance
    const wrappedHandler = async (
      event: IpcMainInvokeEvent,
      ...args: unknown[]
    ) => {
      const windowId = event.sender.id;
      this.associateWindowWithChannel(windowId, channel);

      // Track handler execution time
      const startTime = performance.now();
      try {
        const result = await handler(event, ...(args as T));
        const duration = performance.now() - startTime;
        mainProcessMonitor.recordHandlerTime(channel, duration);
        return result;
      } catch (error) {
        const duration = performance.now() - startTime;
        mainProcessMonitor.recordHandlerTime(channel, duration);
        // Gateway error codes ride along in the message (see ipc-error.ts).
        throw toIpcError(error);
      }
    };

    ipcMain.handle(channel, wrappedHandler);

    // Store cleanup function
    const cleanup = () => {
      ipcMain.removeHandler(channel);
    };

    if (!this.handlers.has(channel)) {
      this.handlers.set(channel, new Set());
    }
    this.handlers.get(channel)!.add(cleanup);
  }

  /**
   * Register a one-time handler (for events)
   */
  registerListener(
    channel: string,
    handler: (event: Electron.IpcMainEvent, ...args: unknown[]) => void
  ): () => void {
    // Wrap handler to track window association
    const wrappedHandler = (
      event: Electron.IpcMainEvent,
      ...args: unknown[]
    ) => {
      const windowId = event.sender.id;
      this.associateWindowWithChannel(windowId, channel);
      handler(event, ...args);
    };

    ipcMain.on(channel, wrappedHandler);

    // Return cleanup function
    const cleanup = () => {
      ipcMain.removeListener(channel, wrappedHandler);
    };

    if (!this.handlers.has(channel)) {
      this.handlers.set(channel, new Set());
    }
    this.handlers.get(channel)!.add(cleanup);

    return cleanup;
  }

  /**
   * Remove a specific handler
   */
  removeHandler(channel: string): void {
    const cleanups = this.handlers.get(channel);
    if (cleanups) {
      cleanups.forEach((cleanup) => cleanup());
      this.handlers.delete(channel);
    }
  }

  /**
   * Clean up all handlers for a specific window
   */
  cleanupWindow(windowId: number): void {
    const channels = this.windowHandlers.get(windowId);
    if (channels) {
      // Note: We don't remove handlers here since they're shared
      // But we track which windows used which channels for debugging
      this.windowHandlers.delete(windowId);
    }
  }

  /**
   * Clean up all handlers
   */
  cleanupAll(): void {
    for (const [channel] of this.handlers) {
      this.removeHandler(channel);
    }
    this.windowHandlers.clear();
  }

  /**
   * Associate a window with a channel for tracking
   */
  private associateWindowWithChannel(windowId: number, channel: string): void {
    if (!this.windowHandlers.has(windowId)) {
      this.windowHandlers.set(windowId, new Set());
    }
    this.windowHandlers.get(windowId)!.add(channel);
  }

  /**
   * Get all registered channels
   */
  getRegisteredChannels(): string[] {
    return Array.from(this.handlers.keys());
  }

  /**
   * Get channels associated with a window
   */
  getWindowChannels(windowId: number): string[] {
    return Array.from(this.windowHandlers.get(windowId) || []);
  }
}

// Singleton instance
export const ipcHandlerRegistry = new IpcHandlerRegistry();
