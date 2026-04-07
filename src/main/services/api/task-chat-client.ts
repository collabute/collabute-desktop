import type {
  TaskAIInsightResponse,
  TaskChatMessage,
  TaskChatRequest,
  TaskChatStreamEvent,
} from "../../../shared/types";

interface TaskChatClientConfig {
  baseUrl: string;
  token: string;
}

export type TaskChatStreamCallback = (event: TaskChatStreamEvent) => void;

export class TaskChatClient {
  private config: TaskChatClientConfig;

  constructor(config: TaskChatClientConfig) {
    this.config = config;
    console.log("[TaskChatClient] Initialized with baseUrl:", config.baseUrl);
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
      return `Task chat request failed (${response.status})`;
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
   * Fetch persisted chat messages for a task.
   */
  async getMessages(
    taskId: string
  ): Promise<TaskChatMessage[]> {
    const url = `${this.config.baseUrl}/api/tasks/${taskId}/ai/messages`;

    console.log("[TaskChatClient] Getting messages:", { url, taskId });

    const response = await fetch(url, {
      method: "GET",
      headers: this.headers,
    });

    if (!response.ok) {
      const errorText = await this.parseApiError(response);
      console.error(
        "[TaskChatClient] Messages request failed:",
        response.status,
        errorText
      );
      throw new Error(errorText);
    }

    const result = (await response.json()) as { messages: TaskChatMessage[] };
    return result.messages;
  }

  /**
   * Fetch an AI-generated insight for a task.
   * Returns a short summary + contextual quick-action suggestions.
   */
  async getInsight(
    taskId: string,
    providerType: string
  ): Promise<TaskAIInsightResponse> {
    const url = `${this.config.baseUrl}/api/tasks/${taskId}/ai/insight`;

    console.log("[TaskChatClient] Getting insight:", { url, taskId, providerType });

    const response = await fetch(url, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify({ providerType }),
    });

    console.log(
      "[TaskChatClient] Insight response:",
      response.status,
      response.statusText
    );

    if (!response.ok) {
      const errorText = await this.parseApiError(response);
      console.error(
        "[TaskChatClient] Insight request failed:",
        response.status,
        errorText
      );
      throw new Error(errorText);
    }

    const result = (await response.json()) as TaskAIInsightResponse;
    console.log("[TaskChatClient] Insight result:", {
      insightLength: result.insight?.length,
      suggestions: result.suggestions?.length,
      stale: result.stale,
    });
    return result;
  }

  /**
   * Send a chat message scoped to a task with SSE streaming response.
   * Returns a cleanup function to abort the stream.
   */
  async sendMessage(
    request: TaskChatRequest,
    onEvent: TaskChatStreamCallback
  ): Promise<() => void> {
    const controller = new AbortController();
    const url = `${this.config.baseUrl}/api/tasks/${request.taskId}/ai/stream`;

    console.log("[TaskChatClient] Sending message:", {
      url,
      taskId: request.taskId,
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
      "[TaskChatClient] Response:",
      response.status,
      response.statusText
    );

    if (!response.ok) {
      const errorText = await this.parseApiError(response);
      console.error(
        "[TaskChatClient] Request failed:",
        response.status,
        errorText
      );
      throw new Error(errorText);
    }

    console.log("[TaskChatClient] Starting to process SSE stream...");
    this.processStream(response, onEvent).catch((error) => {
      console.error("[TaskChatClient] Stream processing error:", error);
      onEvent({
        type: "error",
        error:
          error instanceof Error ? error.message : "Stream processing error",
      });
    });

    return () => {
      console.log("[TaskChatClient] Aborting stream");
      controller.abort();
    };
  }

  private async processStream(
    response: Response,
    onEvent: TaskChatStreamCallback
  ): Promise<void> {
    const reader = response.body?.getReader();
    if (!reader) {
      console.error(
        "[TaskChatClient] No response body available for streaming"
      );
      onEvent({ type: "error", error: "No response body" });
      return;
    }

    const decoder = new TextDecoder();
    let buffer = "";
    let chunkCount = 0;

    console.log("[TaskChatClient] Starting stream processing...");

    try {
      let done = false;
      while (!done) {
        const result = await reader.read();
        done = result.done;
        if (done) {
          console.log(
            "[TaskChatClient] Stream done, total chunks:",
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
              const event = JSON.parse(line.slice(6)) as TaskChatStreamEvent;
              chunkCount++;
              console.log(
                "[TaskChatClient] Stream event #" + chunkCount + ":",
                event.type,
                event.type === "chunk"
                  ? `(content length: ${event.content?.length ?? 0})`
                  : ""
              );

              onEvent(event);

              if (event.type === "done" || event.type === "error") {
                console.log(
                  "[TaskChatClient] Stream terminated with:",
                  event.type
                );
                return;
              }
            } catch (parseError) {
              console.warn(
                "[TaskChatClient] Failed to parse SSE line:",
                line,
                parseError
              );
            }
          } else if (line.startsWith(":")) {
            // SSE comment line, ignore
            continue;
          } else if (line.trim() !== "") {
            console.warn(
              "[TaskChatClient] Unexpected SSE line:",
              line.substring(0, 100)
            );
          }
        }
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        console.error("[TaskChatClient] Stream error:", error);
        onEvent({
          type: "error",
          error: error instanceof Error ? error.message : "Stream error",
        });
      } else {
        console.log("[TaskChatClient] Stream aborted");
      }
    } finally {
      console.log("[TaskChatClient] Releasing reader lock");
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

    console.log("[TaskChatClient] Confirming action:", {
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
        "[TaskChatClient] Confirm action failed:",
        response.status,
        errorText
      );
      return { success: false, error: errorText };
    }

    const result = (await response.json()) as Record<string, unknown>;
    return { success: true, result };
  }

  updateToken(token: string): void {
    console.log("[TaskChatClient] Token updated");
    this.config.token = token;
  }
}

export function createTaskChatClient(
  baseUrl: string,
  token: string
): TaskChatClient {
  return new TaskChatClient({ baseUrl, token });
}
