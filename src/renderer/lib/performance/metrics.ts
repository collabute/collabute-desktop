/**
 * Performance metrics tracking utility
 * Tracks render performance, IPC latency, memory usage, and CPU metrics
 */

interface PerformanceMetric {
  name: string;
  value: number;
  timestamp: number;
  tags?: Record<string, string>;
}

class PerformanceMetrics {
  private metrics: PerformanceMetric[] = [];
  private maxMetrics = 1000; // Keep last 1000 metrics
  private renderStartTimes: Map<string, number> = new Map();
  private ipcCallTimes: Map<string, number> = new Map();

  /**
   * Mark the start of a render operation
   */
  markRenderStart(componentName: string): void {
    const markName = `render:${componentName}`;
    performance.mark(`${markName}:start`);
    this.renderStartTimes.set(componentName, performance.now());
  }

  /**
   * Mark the end of a render operation and record duration
   */
  markRenderEnd(componentName: string): void {
    const markName = `render:${componentName}`;
    const startTime = this.renderStartTimes.get(componentName);

    if (startTime) {
      performance.mark(`${markName}:end`);
      const duration = performance.now() - startTime;

      // Measure render time
      try {
        performance.measure(
          `render:${componentName}`,
          `${markName}:start`,
          `${markName}:end`
        );
      } catch {
        // Ignore if marks don't exist
      }

      this.recordMetric({
        name: "render_time",
        value: duration,
        timestamp: Date.now(),
        tags: { component: componentName },
      });

      this.renderStartTimes.delete(componentName);
    }
  }

  /**
   * Mark the start of an IPC call
   */
  markIpcStart(channel: string): string {
    const callId = `${channel}:${Date.now()}:${Math.random()}`;
    this.ipcCallTimes.set(callId, performance.now());
    return callId;
  }

  /**
   * Mark the end of an IPC call and record latency
   */
  markIpcEnd(callId: string, channel: string): void {
    const startTime = this.ipcCallTimes.get(callId);

    if (startTime) {
      const latency = performance.now() - startTime;

      this.recordMetric({
        name: "ipc_latency",
        value: latency,
        timestamp: Date.now(),
        tags: { channel },
      });

      this.ipcCallTimes.delete(callId);
    }
  }

  /**
   * Record a custom metric
   */
  recordMetric(metric: PerformanceMetric): void {
    this.metrics.push(metric);

    // Keep only last maxMetrics
    if (this.metrics.length > this.maxMetrics) {
      this.metrics.shift();
    }

    // Log slow operations
    if (metric.name === "render_time" && metric.value > 16) {
      console.warn(
        `[Performance] Slow render: ${metric.tags?.component} took ${metric.value.toFixed(2)}ms`
      );
    }

    if (metric.name === "ipc_latency" && metric.value > 100) {
      console.warn(
        `[Performance] Slow IPC: ${metric.tags?.channel} took ${metric.value.toFixed(2)}ms`
      );
    }
  }

  /**
   * Get memory usage metrics
   */
  getMemoryMetrics(): {
    heapUsed: number;
    heapTotal: number;
    external: number;
  } {
    if (typeof performance !== "undefined" && "memory" in performance) {
      const memory = (
        performance as {
          memory: {
            usedJSHeapSize: number;
            totalJSHeapSize: number;
            jsHeapSizeLimit: number;
          };
        }
      ).memory;
      return {
        heapUsed: memory.usedJSHeapSize,
        heapTotal: memory.totalJSHeapSize,
        external: memory.jsHeapSizeLimit - memory.totalJSHeapSize,
      };
    }
    return { heapUsed: 0, heapTotal: 0, external: 0 };
  }

  /**
   * Get all metrics
   */
  getMetrics(): PerformanceMetric[] {
    return [...this.metrics];
  }

  /**
   * Get metrics by name
   */
  getMetricsByName(name: string): PerformanceMetric[] {
    return this.metrics.filter((m) => m.name === name);
  }

  /**
   * Get average metric value by name
   */
  getAverageMetric(name: string): number {
    const metrics = this.getMetricsByName(name);
    if (metrics.length === 0) return 0;
    const sum = metrics.reduce((acc, m) => acc + m.value, 0);
    return sum / metrics.length;
  }

  /**
   * Clear all metrics
   */
  clear(): void {
    this.metrics = [];
    this.renderStartTimes.clear();
    this.ipcCallTimes.clear();
  }
}

// Singleton instance
export const performanceMetrics = new PerformanceMetrics();

// Auto-track memory usage periodically
if (typeof window !== "undefined") {
  setInterval(() => {
    const memory = performanceMetrics.getMemoryMetrics();
    if (memory.heapUsed > 0) {
      performanceMetrics.recordMetric({
        name: "memory_usage",
        value: memory.heapUsed / 1024 / 1024, // Convert to MB
        timestamp: Date.now(),
      });
    }
  }, 30000); // Every 30 seconds
}
