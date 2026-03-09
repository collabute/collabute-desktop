/**
 * PostHog Logger Service
 * Sends logs to PostHog via OTLP HTTP format (required for PostHog Logs feature)
 */

import { app } from "electron";
import { net } from "electron";

type LogLevel = "trace" | "debug" | "info" | "warn" | "error" | "fatal";

interface LogContext {
  sessionId?: string;
  distinctId?: string;
  component?: string;
  [key: string]: unknown;
}

// OTLP severity numbers (matches OpenTelemetry spec)
const SEVERITY_NUMBERS: Record<LogLevel, number> = {
  trace: 1,
  debug: 5,
  info: 9,
  warn: 13,
  error: 17,
  fatal: 21,
};

const SEVERITY_TEXT: Record<LogLevel, string> = {
  trace: "TRACE",
  debug: "DEBUG",
  info: "INFO",
  warn: "WARN",
  error: "ERROR",
  fatal: "FATAL",
};

interface OTLPLogRecord {
  timeUnixNano: string;
  severityNumber: number;
  severityText: string;
  body: { stringValue: string };
  attributes: Array<{
    key: string;
    value: { stringValue?: string; intValue?: string; boolValue?: boolean };
  }>;
}

class PostHogLoggerService {
  private apiKey: string | null = null;
  private host: string = "https://us.i.posthog.com";
  private isInitialized = false;
  private sessionId: string | null = null;
  private distinctId: string | null = null;
  private pendingLogs: OTLPLogRecord[] = [];
  private flushTimer: NodeJS.Timeout | null = null;
  private readonly FLUSH_INTERVAL_MS = 5000;
  private readonly MAX_BATCH_SIZE = 10;

  /**
   * Initialize the PostHog logger
   */
  initialize(): void {
    this.apiKey = process.env.POSTHOG_API_KEY ?? null;
    this.host = process.env.POSTHOG_HOST ?? "https://us.i.posthog.com";

    if (!this.apiKey) {
      console.warn(
        "[PostHogLogger] API key not found. Logging to PostHog disabled."
      );
      return;
    }

    this.isInitialized = true;
    this.startFlushTimer();
    console.log("[PostHogLogger] Initialized successfully");

    // Send a test log to verify connection
    this.info("PostHog logger initialized", { component: "posthog-logger" });
  }

  /**
   * Start the periodic flush timer
   */
  private startFlushTimer(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }
    this.flushTimer = setInterval(() => {
      void this.flush();
    }, this.FLUSH_INTERVAL_MS);
  }

  /**
   * Set session context for linking logs to session replay
   */
  setSessionContext(sessionId: string | null, distinctId: string | null): void {
    this.sessionId = sessionId;
    this.distinctId = distinctId;
  }

  /**
   * Convert a value to OTLP attribute format
   */
  private toOTLPAttribute(
    key: string,
    value: unknown
  ): {
    key: string;
    value: { stringValue?: string; intValue?: string; boolValue?: boolean };
  } {
    if (typeof value === "boolean") {
      return { key, value: { boolValue: value } };
    }
    if (typeof value === "number") {
      return { key, value: { intValue: String(value) } };
    }
    return { key, value: { stringValue: String(value) } };
  }

  /**
   * Queue a log record in OTLP format
   */
  private queueLog(
    level: LogLevel,
    message: string,
    context?: LogContext
  ): void {
    if (!this.isInitialized || !this.apiKey) {
      return;
    }

    const attributes: Array<{
      key: string;
      value: { stringValue?: string; intValue?: string; boolValue?: boolean };
    }> = [
      this.toOTLPAttribute("service.name", "collabute-desktop"),
      this.toOTLPAttribute("service.version", app.getVersion()),
      this.toOTLPAttribute(
        "deployment.environment",
        app.isPackaged ? "production" : "development"
      ),
      this.toOTLPAttribute("os.type", process.platform),
      this.toOTLPAttribute("process.type", "main"),
    ];

    // Add session context for replay linking
    if (this.sessionId) {
      attributes.push(this.toOTLPAttribute("$session_id", this.sessionId));
    }
    if (this.distinctId) {
      attributes.push(this.toOTLPAttribute("distinct_id", this.distinctId));
    }

    // Add custom context
    if (context) {
      for (const [key, value] of Object.entries(context)) {
        if (value !== undefined && value !== null) {
          attributes.push(this.toOTLPAttribute(key, value));
        }
      }
    }

    const logRecord: OTLPLogRecord = {
      timeUnixNano: String(Date.now() * 1_000_000), // Convert ms to nanoseconds
      severityNumber: SEVERITY_NUMBERS[level],
      severityText: SEVERITY_TEXT[level],
      body: { stringValue: message },
      attributes,
    };

    this.pendingLogs.push(logRecord);

    // Flush immediately for errors/fatals
    if (
      this.pendingLogs.length >= this.MAX_BATCH_SIZE ||
      level === "error" ||
      level === "fatal"
    ) {
      void this.flush();
    }
  }

  /**
   * Build OTLP request body
   */
  private buildOTLPBody(): object {
    return {
      resourceLogs: [
        {
          resource: {
            attributes: [
              this.toOTLPAttribute("service.name", "collabute-desktop"),
              this.toOTLPAttribute("service.version", app.getVersion()),
              this.toOTLPAttribute(
                "deployment.environment",
                app.isPackaged ? "production" : "development"
              ),
              this.toOTLPAttribute("os.type", process.platform),
            ],
          },
          scopeLogs: [
            {
              scope: {
                name: "collabute-desktop-main",
                version: app.getVersion(),
              },
              logRecords: this.pendingLogs,
            },
          ],
        },
      ],
    };
  }

  /**
   * Flush pending logs to PostHog via OTLP
   */
  private async flush(): Promise<void> {
    if (this.pendingLogs.length === 0 || !this.apiKey) {
      return;
    }

    const body = this.buildOTLPBody();
    const logsCount = this.pendingLogs.length;
    this.pendingLogs = [];

    try {
      const request = net.request({
        method: "POST",
        url: `${this.host}/i/v1/logs`,
      });

      request.setHeader("Content-Type", "application/json");
      request.setHeader("Authorization", `Bearer ${this.apiKey}`);

      const jsonBody = JSON.stringify(body);

      await new Promise<void>((resolve, reject) => {
        request.on("response", (response) => {
          let responseBody = "";
          response.on("data", (chunk) => {
            responseBody += chunk.toString();
          });
          response.on("end", () => {
            if (
              response.statusCode &&
              response.statusCode >= 200 &&
              response.statusCode < 300
            ) {
              console.log(
                `[PostHogLogger] Sent ${logsCount} logs successfully`
              );
              resolve();
            } else {
              console.warn(
                `[PostHogLogger] API returned ${response.statusCode}: ${responseBody}`
              );
              reject(new Error(`PostHog API returned ${response.statusCode}`));
            }
          });
        });
        request.on("error", (error) => {
          console.warn("[PostHogLogger] Request error:", error);
          reject(error);
        });
        request.write(jsonBody);
        request.end();
      });
    } catch (error) {
      console.warn("[PostHogLogger] Failed to send logs:", error);
    }
  }

  /**
   * Log methods for each severity level
   */
  trace(message: string, context?: LogContext): void {
    this.queueLog("trace", message, context);
  }

  debug(message: string, context?: LogContext): void {
    this.queueLog("debug", message, context);
  }

  info(message: string, context?: LogContext): void {
    this.queueLog("info", message, context);
  }

  warn(message: string, context?: LogContext): void {
    this.queueLog("warn", message, context);
  }

  error(message: string, context?: LogContext): void {
    this.queueLog("error", message, context);
  }

  fatal(message: string, context?: LogContext): void {
    this.queueLog("fatal", message, context);
  }

  /**
   * Log an error object with stack trace
   */
  logError(error: Error, context?: LogContext): void {
    this.error(error.message, {
      ...context,
      errorName: error.name,
      errorStack: error.stack,
    });
  }

  /**
   * Capture an exception with PostHog exception attributes
   */
  captureException(
    error: Error,
    severity: "fatal" | "error" | "warning" | "info" = "error",
    context?: LogContext
  ): void {
    const levelMap: Record<string, LogLevel> = {
      fatal: "fatal",
      error: "error",
      warning: "warn",
      info: "info",
    };
    const level = levelMap[severity] ?? "error";

    this.queueLog(level, error.message, {
      ...context,
      $exception_type: error.name,
      $exception_message: error.message,
      $exception_stack_trace_raw: error.stack,
      $exception_level: severity,
      $exception_source: "main",
    });
  }

  /**
   * Capture a fatal error (app crash level)
   */
  captureFatalError(error: Error, context?: LogContext): void {
    this.captureException(error, "fatal", context);
    console.error("[PostHogLogger] FATAL:", error.message, error.stack);
  }

  /**
   * Capture a warning
   */
  captureWarning(message: string, context?: LogContext): void {
    this.captureException(new Error(message), "warning", context);
  }

  /**
   * Shutdown the logger gracefully
   */
  async shutdown(): Promise<void> {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }

    // Final flush
    await this.flush();
    this.isInitialized = false;
    console.log("[PostHogLogger] Shutdown complete");
  }
}

// Export singleton instance
export const posthogLogger = new PostHogLoggerService();
