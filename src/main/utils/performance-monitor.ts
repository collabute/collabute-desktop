import { timerRegistry } from "./timer-registry";

/**
 * Performance monitoring for main process
 * Tracks memory usage, CPU time, and IPC handler performance
 */

interface MainProcessMetrics {
  memory: NodeJS.MemoryUsage;
  cpuUsage: NodeJS.CpuUsage;
  timestamp: number;
}

class MainProcessMonitor {
  private metrics: MainProcessMetrics[] = [];
  private maxMetrics = 100; // Keep last 100 snapshots
  private monitoringInterval: NodeJS.Timeout | null = null;
  private handlerTimings: Map<string, number[]> = new Map();

  /**
   * Start monitoring performance metrics
   */
  startMonitoring(intervalMs: number = 60000): void {
    if (this.monitoringInterval) return;

    this.monitoringInterval = timerRegistry.setInterval(() => {
      this.captureMetrics();
    }, intervalMs);

    // Capture initial metrics
    this.captureMetrics();
  }

  /**
   * Stop monitoring
   */
  stopMonitoring(): void {
    if (this.monitoringInterval) {
      timerRegistry.clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
  }

  /**
   * Capture current performance metrics
   */
  private captureMetrics(): void {
    const memory = process.memoryUsage();
    const cpuUsage = process.cpuUsage();

    this.metrics.push({
      memory,
      cpuUsage,
      timestamp: Date.now(),
    });

    // Keep only last maxMetrics
    if (this.metrics.length > this.maxMetrics) {
      this.metrics.shift();
    }

    // Log warnings for high memory usage
    const memoryMB = memory.heapUsed / 1024 / 1024;
    if (memoryMB > 500) {
      console.warn(
        `[Performance] High memory usage: ${memoryMB.toFixed(2)}MB`,
      );
    }
  }

  /**
   * Record IPC handler execution time
   */
  recordHandlerTime(channel: string, duration: number): void {
    if (!this.handlerTimings.has(channel)) {
      this.handlerTimings.set(channel, []);
    }
    const timings = this.handlerTimings.get(channel)!;
    timings.push(duration);

    // Keep only last 100 timings per channel
    if (timings.length > 100) {
      timings.shift();
    }

    // Warn on slow handlers
    if (duration > 100) {
      console.warn(
        `[Performance] Slow IPC handler: ${channel} took ${duration.toFixed(2)}ms`,
      );
    }
  }

  /**
   * Get current memory usage
   */
  getCurrentMemory(): NodeJS.MemoryUsage {
    return process.memoryUsage();
  }

  /**
   * Get average handler time for a channel
   */
  getAverageHandlerTime(channel: string): number {
    const timings = this.handlerTimings.get(channel);
    if (!timings || timings.length === 0) return 0;
    const sum = timings.reduce((acc, t) => acc + t, 0);
    return sum / timings.length;
  }

  /**
   * Get all metrics
   */
  getMetrics(): MainProcessMetrics[] {
    return [...this.metrics];
  }

  /**
   * Get latest metrics snapshot
   */
  getLatestMetrics(): MainProcessMetrics | null {
    return this.metrics[this.metrics.length - 1] || null;
  }

  /**
   * Clear all metrics
   */
  clear(): void {
    this.metrics = [];
    this.handlerTimings.clear();
  }
}

// Singleton instance
export const mainProcessMonitor = new MainProcessMonitor();
