import type {
  QARequest,
  QAStatusResponse,
  QAStreamEvent,
} from "../../../shared/types";

interface QAClientConfig {
  baseUrl: string;
  token: string;
}

export type QAStreamCallback = (event: QAStreamEvent) => void;

export class QAClient {
  private config: QAClientConfig;

  constructor(config: QAClientConfig) {
    this.config = config;
  }

  private get headers(): HeadersInit {
    return {
      Authorization: `Bearer ${this.config.token}`,
      "Content-Type": "application/json",
    };
  }

  async getStatus(meetingId: string): Promise<QAStatusResponse> {
    const response = await fetch(
      `${this.config.baseUrl}/api/meetings/${meetingId}/qa/status`,
      { headers: this.headers },
    );

    if (!response.ok) {
      throw new Error(`Failed to get Q&A status: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Ask a question with SSE streaming response
   * Returns a cleanup function to abort the stream
   */
  async askQuestion(
    meetingId: string,
    request: QARequest,
    onEvent: QAStreamCallback,
  ): Promise<() => void> {
    const controller = new AbortController();

    const response = await fetch(
      `${this.config.baseUrl}/api/meetings/${meetingId}/qa/stream`,
      {
        method: "POST",
        headers: this.headers,
        body: JSON.stringify(request),
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      if (response.status === 429) {
        const data = await response.json();
        throw new QARateLimitError(data.message, data.retryAfter);
      }
      throw new Error(`Q&A request failed: ${response.statusText}`);
    }

    // Process SSE stream
    this.processStream(response, onEvent);

    // Return cleanup function
    return () => controller.abort();
  }

  private async processStream(
    response: Response,
    onEvent: QAStreamCallback,
  ): Promise<void> {
    const reader = response.body?.getReader();
    if (!reader) {
      onEvent({ type: "error", error: "No response body" });
      return;
    }

    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");

        // Keep the last incomplete line in buffer
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const event = JSON.parse(line.slice(6)) as QAStreamEvent;
              onEvent(event);

              if (event.type === "done" || event.type === "error") {
                return;
              }
            } catch {
              // Skip invalid JSON lines
            }
          }
        }
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        onEvent({
          type: "error",
          error: error instanceof Error ? error.message : "Stream error",
        });
      }
    } finally {
      reader.releaseLock();
    }
  }

  updateToken(token: string): void {
    this.config.token = token;
  }
}

export class QARateLimitError extends Error {
  constructor(
    message: string,
    public readonly retryAfter: number,
  ) {
    super(message);
    this.name = "QARateLimitError";
  }
}

export function createQAClient(baseUrl: string, token: string): QAClient {
  return new QAClient({ baseUrl, token });
}
