import { deviceTimeZone, TIME_ZONE_HEADER } from "../../../shared/lib/device-time-zone";
import type {
  ChatMessagePart,
  QARequest,
  QAStatusResponse,
  QAStreamEvent,
} from "../../../shared/types";

interface QAClientConfig {
  baseUrl: string;
  token: string;
}

export type QAStreamCallback = (event: QAStreamEvent) => void;

// File part type following Vercel AI SDK conventions
export interface FilePart {
  type: "file";
  mediaType: string;
  url: string; // data URL (base64 encoded)
  filename?: string;
}

/** A controller that also aborts when the caller's signal does. */
function linkAbortController(signal?: AbortSignal): AbortController {
  const controller = new AbortController();
  if (signal?.aborted) {
    controller.abort();
  } else {
    signal?.addEventListener("abort", () => controller.abort(), {
      once: true,
    });
  }
  return controller;
}

export class QAClient {
  private config: QAClientConfig;

  constructor(config: QAClientConfig) {
    this.config = config;
    console.log("[QAClient] Initialized with baseUrl:", config.baseUrl);
  }

  private get headers(): HeadersInit {
    return {
      Authorization: `Bearer ${this.config.token}`,
      "Content-Type": "application/json",
    };
  }

  private async parseApiError(response: Response): Promise<{
    code?: string;
    message: string;
  }> {
    const text = await response.text().catch(() => "");
    if (!text) {
      return { message: `Q&A request failed (${response.status})` };
    }

    try {
      const json = JSON.parse(text) as {
        code?: string;
        error?: string;
        message?: string;
        retryAfter?: number;
      };
      return {
        code: json.code,
        message: json.error ?? json.message ?? text,
      };
    } catch {
      return { message: text };
    }
  }

  async getStatus(meetingId: string): Promise<QAStatusResponse> {
    const url = `${this.config.baseUrl}/api/meetings/${meetingId}/qa/status`;
    console.log("[QAClient] Getting status:", url);

    const response = await fetch(url, { headers: this.headers });
    console.log(
      "[QAClient] Status response:",
      response.status,
      response.statusText
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      console.error(
        "[QAClient] Status request failed:",
        response.status,
        errorText
      );
      throw new Error(`Failed to get Q&A status: ${response.statusText}`);
    }

    const result = await response.json();
    console.log("[QAClient] Status result:", result);
    return result;
  }

  /**
   * Ask a question with SSE streaming response
   * Returns a cleanup function to abort the stream
   */
  async askQuestion(
    meetingId: string,
    request: QARequest,
    onEvent: QAStreamCallback,
    signal?: AbortSignal
  ): Promise<() => void> {
    const controller = linkAbortController(signal);
    const url = `${this.config.baseUrl}/api/meetings/${meetingId}/qa/stream`;

    console.log("[QAClient] Asking question:", {
      url,
      meetingId,
      question: request.question?.substring(0, 50),
    });

    const zone = deviceTimeZone();
    const response = await fetch(url, {
      method: "POST",
      headers: zone ? { ...this.headers, [TIME_ZONE_HEADER]: zone } : this.headers,
      body: JSON.stringify(zone ? { timezone: zone, ...request } : request),
      signal: controller.signal,
    });

    console.log(
      "[QAClient] Question response:",
      response.status,
      response.statusText
    );

    if (!response.ok) {
      if (response.status === 429) {
        const data = await response.json();
        console.warn("[QAClient] Rate limited:", data);
        throw new QARateLimitError(data.message, data.retryAfter);
      }
      const errorData = await this.parseApiError(response);
      const errorText = errorData.code
        ? `${errorData.code}: ${errorData.message}`
        : errorData.message;
      console.error(
        "[QAClient] Question request failed:",
        response.status,
        errorText
      );
      throw new Error(errorText);
    }

    console.log("[QAClient] Starting to process SSE stream...");
    // Don't await - let it process in background, but ensure it starts immediately
    this.processStream(response, onEvent).catch((error) => {
      console.error("[QAClient] Stream processing error:", error);
      onEvent({
        type: "error",
        error:
          error instanceof Error ? error.message : "Stream processing error",
      });
    });

    // Return cleanup function
    return () => {
      console.log("[QAClient] Aborting stream");
      controller.abort();
    };
  }

  /**
   * Ask a question with file attachments using JSON parts array
   * Files are sent as data URLs in the parts array (Vercel AI SDK format)
   * Returns a cleanup function to abort the stream
   */
  async askQuestionWithFiles(
    meetingId: string,
    request: QARequest,
    fileParts: FilePart[],
    onEvent: QAStreamCallback,
    signal?: AbortSignal
  ): Promise<() => void> {
    const controller = linkAbortController(signal);
    const url = `${this.config.baseUrl}/api/meetings/${meetingId}/qa/stream`;

    console.log("[QAClient] Asking question with files:", {
      url,
      meetingId,
      question: request.question?.substring(0, 50),
      fileCount: fileParts.length,
    });

    const parts: ChatMessagePart[] = [];

    if (request.parts && request.parts.length > 0) {
      parts.push(...request.parts);
    } else if (request.question && request.question.trim()) {
      parts.push({ type: "text", text: request.question });
    }

    parts.push(...fileParts);

    const zone = deviceTimeZone();
    const body = {
      ...(zone ? { timezone: zone } : {}),
      ...request,
      parts,
    };

    const response = await fetch(url, {
      method: "POST",
      headers: zone ? { ...this.headers, [TIME_ZONE_HEADER]: zone } : this.headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    console.log(
      "[QAClient] Question response:",
      response.status,
      response.statusText
    );

    if (!response.ok) {
      if (response.status === 429) {
        const data = await response.json();
        console.warn("[QAClient] Rate limited:", data);
        throw new QARateLimitError(data.message, data.retryAfter);
      }
      const errorData = await this.parseApiError(response);
      const errorText = errorData.code
        ? `${errorData.code}: ${errorData.message}`
        : errorData.message;
      console.error(
        "[QAClient] Question request failed:",
        response.status,
        errorText
      );
      throw new Error(errorText);
    }

    console.log("[QAClient] Starting to process SSE stream...");
    this.processStream(response, onEvent).catch((error) => {
      console.error("[QAClient] Stream processing error:", error);
      onEvent({
        type: "error",
        error:
          error instanceof Error ? error.message : "Stream processing error",
      });
    });

    return () => {
      console.log("[QAClient] Aborting stream");
      controller.abort();
    };
  }

  private async processStream(
    response: Response,
    onEvent: QAStreamCallback
  ): Promise<void> {
    const reader = response.body?.getReader();
    if (!reader) {
      console.error("[QAClient] No response body available for streaming");
      onEvent({ type: "error", error: "No response body" });
      return;
    }

    const decoder = new TextDecoder();
    let buffer = "";
    let chunkCount = 0;

    console.log("[QAClient] Starting stream processing...");

    const processLine = (line: string): boolean => {
      if (line.trim() === "") return false;

      if (line.startsWith("data: ")) {
        try {
          const event = JSON.parse(line.slice(6)) as QAStreamEvent;
          chunkCount++;
          console.log(
            "[QAClient] Stream event #" + chunkCount + ":",
            event.type,
            event.type === "chunk"
              ? `(content length: ${event.content?.length ?? 0})`
              : ""
          );

          onEvent(event);

          if (event.type === "done" || event.type === "error") {
            console.log("[QAClient] Stream terminated with:", event.type);
            return true;
          }
          return false;
        } catch (parseError) {
          console.warn(
            "[QAClient] Failed to parse SSE line:",
            line,
            parseError
          );
          return false;
        }
      }

      if (line.startsWith(":")) {
        return false;
      }

      console.warn("[QAClient] Unexpected SSE line:", line.substring(0, 100));
      return false;
    };

    try {
      while (true) {
        const result = await reader.read();
        if (result.done) {
          console.log("[QAClient] Stream done, total chunks:", chunkCount);
          break;
        }
        const value = result.value;

        const decoded = decoder.decode(value, { stream: true });
        buffer += decoded;
        const lines = buffer.split("\n");

        // Keep the last incomplete line in buffer
        buffer = lines.pop() ?? "";

        // Process all complete lines immediately
        for (const line of lines) {
          if (processLine(line)) {
            return;
          }
        }
      }

      // Flush final frame even without trailing newline; surface an error on premature EOF.
      buffer += decoder.decode();
      if (buffer.trim() && processLine(buffer)) {
        return;
      }

      onEvent({
        type: "error",
        error: "Q&A stream ended before completion. Please try again.",
      });
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        console.error("[QAClient] Stream error:", error);
        onEvent({
          type: "error",
          error: error instanceof Error ? error.message : "Stream error",
        });
      } else {
        console.log("[QAClient] Stream aborted");
      }
    } finally {
      console.log("[QAClient] Releasing reader lock");
      reader.releaseLock();
    }
  }

  updateToken(token: string): void {
    console.log("[QAClient] Token updated");
    this.config.token = token;
  }
}

export class QARateLimitError extends Error {
  constructor(
    message: string,
    public readonly retryAfter: number
  ) {
    super(message);
    this.name = "QARateLimitError";
  }
}

export function createQAClient(baseUrl: string, token: string): QAClient {
  return new QAClient({ baseUrl, token });
}
