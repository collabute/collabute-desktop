import type {
  TaskListChatMessage,
  TaskListChatRequest,
  TaskListChatStreamEvent,
} from "../../../shared/types";

interface TaskListChatClientConfig {
  baseUrl: string;
  token: string;
}

export type TaskListChatStreamCallback = (
  event: TaskListChatStreamEvent
) => void;

export class TaskListChatClient {
  private config: TaskListChatClientConfig;

  constructor(config: TaskListChatClientConfig) {
    this.config = config;
    console.log(
      "[TaskListChatClient] Initialized with baseUrl:",
      config.baseUrl
    );
  }

  private get headers(): HeadersInit {
    return {
      Authorization: `Bearer ${this.config.token}`,
      "Content-Type": "application/json",
    };
  }

  private async parseApiError(response: Response): Promise<string> {
    const text = await response.text().catch(() => "");
    if (!text) {
      return `Task list chat request failed (${response.status})`;
    }

    try {
      const json = JSON.parse(text) as {
        code?: string;
        error?: string;
        message?: string;
      };
      const code = json.code ?? "";
      const detail = json.error ?? json.message ?? text;
      return code ? `${code}: ${detail}` : detail;
    } catch {
      return text;
    }
  }

  /**
   * Fetch persisted chat messages for the task-list co-pilot.
   */
  async getMessages(): Promise<TaskListChatMessage[]> {
    const url = `${this.config.baseUrl}/api/tasks/ai/messages`;

    console.log("[TaskListChatClient] Getting messages:", { url });

    const response = await fetch(url, {
      method: "GET",
      headers: this.headers,
    });

    if (!response.ok) {
      const errorText = await this.parseApiError(response);
      console.error(
        "[TaskListChatClient] Messages request failed:",
        response.status,
        errorText
      );
      throw new Error(errorText);
    }

    const result = (await response.json()) as {
      messages: TaskListChatMessage[];
    };
    return result.messages;
  }

  /**
   * Send a chat message to the task-list AI co-pilot with SSE streaming response.
   * Returns a cleanup function to abort the stream.
   */
  async sendMessage(
    request: TaskListChatRequest,
    onEvent: TaskListChatStreamCallback
  ): Promise<() => void> {
    const controller = new AbortController();
    const url = `${this.config.baseUrl}/api/tasks/ai/stream`;

    console.log("[TaskListChatClient] Sending message:", {
      url,
      message: request.message?.substring(0, 50),
      conversationId: request.conversationId,
      providerType: request.providerType,
    });

    const response = await fetch(url, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify(request),
      signal: controller.signal,
    });

    console.log(
      "[TaskListChatClient] Response:",
      response.status,
      response.statusText
    );

    if (!response.ok) {
      const errorText = await this.parseApiError(response);
      console.error(
        "[TaskListChatClient] Request failed:",
        response.status,
        errorText
      );
      throw new Error(errorText);
    }

    console.log("[TaskListChatClient] Starting to process SSE stream...");
    this.processStream(response, onEvent).catch((error) => {
      console.error("[TaskListChatClient] Stream processing error:", error);
      onEvent({
        type: "error",
        error:
          error instanceof Error ? error.message : "Stream processing error",
      });
    });

    return () => {
      console.log("[TaskListChatClient] Aborting stream");
      controller.abort();
    };
  }

  private async processStream(
    response: Response,
    onEvent: TaskListChatStreamCallback
  ): Promise<void> {
    const reader = response.body?.getReader();
    if (!reader) {
      console.error(
        "[TaskListChatClient] No response body available for streaming"
      );
      onEvent({ type: "error", error: "No response body" });
      return;
    }

    const decoder = new TextDecoder();
    let buffer = "";
    let chunkCount = 0;

    console.log("[TaskListChatClient] Starting stream processing...");

    try {
      let done = false;
      while (!done) {
        const result = await reader.read();
        done = result.done;
        if (done) {
          console.log(
            "[TaskListChatClient] Stream done, total chunks:",
            chunkCount
          );
          break;
        }
        const value = result.value;

        const decoded = decoder.decode(value, { stream: true });
        buffer += decoded;
        const lines = buffer.split("\n");

        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (line.trim() === "") continue;

          if (line.startsWith("data: ")) {
            try {
              const event = JSON.parse(
                line.slice(6)
              ) as TaskListChatStreamEvent;
              chunkCount++;

              onEvent(event);

              if (event.type === "done" || event.type === "error") {
                console.log(
                  "[TaskListChatClient] Stream terminated with:",
                  event.type
                );
                return;
              }
            } catch (parseError) {
              console.warn(
                "[TaskListChatClient] Failed to parse SSE line:",
                line,
                parseError
              );
            }
          } else if (line.startsWith(":")) {
            // SSE comment line, ignore
            continue;
          } else if (line.trim() !== "") {
            console.warn(
              "[TaskListChatClient] Unexpected SSE line:",
              line.substring(0, 100)
            );
          }
        }
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        console.error("[TaskListChatClient] Stream error:", error);
        onEvent({
          type: "error",
          error: error instanceof Error ? error.message : "Stream error",
        });
      } else {
        console.log("[TaskListChatClient] Stream aborted");
      }
    } finally {
      console.log("[TaskListChatClient] Releasing reader lock");
      reader.releaseLock();
    }
  }

  /**
   * Confirm or cancel a pending task action.
   */
  async confirmAction(
    payload: {
      pendingId: string;
      confirmed: boolean;
      modifications?: Record<string, unknown>;
    }
  ): Promise<{ success: boolean; result?: Record<string, unknown>; error?: string }> {
    const url = `${this.config.baseUrl}/api/tasks/ai/confirm-action`;

    console.log("[TaskListChatClient] Confirming action:", {
      url,
      pendingId: payload.pendingId,
      confirmed: payload.confirmed,
    });

    const response = await fetch(url, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await this.parseApiError(response);
      console.error(
        "[TaskListChatClient] Confirm action failed:",
        response.status,
        errorText
      );
      return { success: false, error: errorText };
    }

    const result = (await response.json()) as Record<string, unknown>;
    return { success: true, result };
  }

  updateToken(token: string): void {
    console.log("[TaskListChatClient] Token updated");
    this.config.token = token;
  }
}

export function createTaskListChatClient(
  baseUrl: string,
  token: string
): TaskListChatClient {
  return new TaskListChatClient({ baseUrl, token });
}
