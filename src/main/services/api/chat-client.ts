import type {
  ChatStreamEvent,
  ChatRequest,
  ChatMessagePart,
} from "../../../shared/types";

interface ChatClientConfig {
  baseUrl: string;
  token: string;
}

// File part type following Vercel AI SDK conventions
export interface FilePart {
  type: "file";
  mediaType: string;
  url: string; // data URL (base64 encoded)
  filename?: string;
}

export type ChatStreamCallback = (event: ChatStreamEvent) => void;

export class ChatClient {
  private config: ChatClientConfig;

  constructor(config: ChatClientConfig) {
    this.config = config;
    console.log("[ChatClient] Initialized with baseUrl:", config.baseUrl);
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
      return `Chat request failed (${response.status})`;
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
   * Send a chat message with SSE streaming response
   * Returns a cleanup function to abort the stream
   */
  async sendMessage(
    request: ChatRequest,
    onEvent: ChatStreamCallback
  ): Promise<() => void> {
    const controller = new AbortController();
    const url = `${this.config.baseUrl}/api/chat/stream`;

    console.log("[ChatClient] Sending message:", {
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

    console.log("[ChatClient] Response:", response.status, response.statusText);

    if (!response.ok) {
      const errorText = await this.parseApiError(response);
      console.error("[ChatClient] Request failed:", response.status, errorText);
      throw new Error(errorText);
    }

    console.log("[ChatClient] Starting to process SSE stream...");
    // Don't await - let it process in background, but ensure it starts immediately
    this.processStream(response, onEvent).catch((error) => {
      console.error("[ChatClient] Stream processing error:", error);
      onEvent({
        type: "error",
        error:
          error instanceof Error ? error.message : "Stream processing error",
      });
    });

    return () => {
      console.log("[ChatClient] Aborting stream");
      controller.abort();
    };
  }

  /**
   * Send a chat message with file attachments using JSON with parts array
   * Files are sent as data URLs in the parts array (Vercel AI SDK format)
   * Returns a cleanup function to abort the stream
   */
  async sendMessageWithFiles(
    request: ChatRequest,
    fileParts: FilePart[],
    onEvent?: ChatStreamCallback
  ): Promise<() => void> {
    const controller = new AbortController();
    const url = `${this.config.baseUrl}/api/chat/stream`;

    console.log("[ChatClient] Sending message with files:", {
      url,
      message: request.message?.substring(0, 50),
      conversationId: request.conversationId,
      fileCount: fileParts.length,
    });

    // Build parts array with request parts + file parts
    const parts: ChatMessagePart[] = [];

    if (request.parts && request.parts.length > 0) {
      parts.push(...request.parts);
    } else if (request.message && request.message.trim()) {
      parts.push({ type: "text", text: request.message });
    }

    // Add file parts
    parts.push(...fileParts);

    // Build request body
    const body = {
      message: request.message || "",
      parts,
      conversationId: request.conversationId,
      meetingId: request.meetingId,
      providerType: request.providerType,
      retrieval: request.retrieval,
    };

    // Log what we're sending for debugging
    console.log("[ChatClient] JSON request with parts:", {
      hasMessage: !!request.message,
      hasConversationId: !!request.conversationId,
      providerType: request.providerType,
      partsCount: parts.length,
      filePartsCount: fileParts.length,
    });

    const response = await fetch(url, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    console.log("[ChatClient] Response:", response.status, response.statusText);

    if (!response.ok) {
      const errorText = await this.parseApiError(response);
      console.error("[ChatClient] Request failed:", response.status, errorText);
      throw new Error(errorText);
    }

    if (onEvent) {
      console.log("[ChatClient] Starting to process SSE stream...");
      // Don't await - let it process in background, but ensure it starts immediately
      this.processStream(response, onEvent).catch((error) => {
        console.error("[ChatClient] Stream processing error:", error);
        onEvent({
          type: "error",
          error:
            error instanceof Error ? error.message : "Stream processing error",
        });
      });
    }

    return () => {
      console.log("[ChatClient] Aborting stream");
      controller.abort();
    };
  }

  private async processStream(
    response: Response,
    onEvent: ChatStreamCallback
  ): Promise<void> {
    const reader = response.body?.getReader();
    if (!reader) {
      console.error("[ChatClient] No response body available for streaming");
      onEvent({ type: "error", error: "No response body" });
      return;
    }

    const decoder = new TextDecoder();
    let buffer = "";
    let chunkCount = 0;

    console.log("[ChatClient] Starting stream processing...");

    try {
      let done = false;
      while (!done) {
        const result = await reader.read();
        done = result.done;
        if (done) {
          console.log("[ChatClient] Stream done, total chunks:", chunkCount);
          break;
        }
        const value = result.value;

        const decoded = decoder.decode(value, { stream: true });
        buffer += decoded;
        const lines = buffer.split("\n");

        buffer = lines.pop() ?? "";

        // Process all complete lines immediately
        for (const line of lines) {
          if (line.trim() === "") continue; // Skip empty lines

          if (line.startsWith("data: ")) {
            try {
              const event = JSON.parse(line.slice(6)) as ChatStreamEvent;
              chunkCount++;
              console.log(
                "[ChatClient] Stream event #" + chunkCount + ":",
                event.type,
                event.type === "chunk"
                  ? `(content length: ${event.content?.length ?? 0})`
                  : ""
              );

              // Send event immediately - don't wait
              onEvent(event);

              if (event.type === "done" || event.type === "error") {
                console.log("[ChatClient] Stream terminated with:", event.type);
                return;
              }
            } catch (parseError) {
              console.warn(
                "[ChatClient] Failed to parse SSE line:",
                line,
                parseError
              );
            }
          } else if (line.startsWith(":")) {
            // SSE comment line, ignore
            continue;
          } else if (line.trim() !== "") {
            // Log unexpected lines for debugging
            console.warn(
              "[ChatClient] Unexpected SSE line:",
              line.substring(0, 100)
            );
          }
        }
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        console.error("[ChatClient] Stream error:", error);
        onEvent({
          type: "error",
          error: error instanceof Error ? error.message : "Stream error",
        });
      } else {
        console.log("[ChatClient] Stream aborted");
      }
    } finally {
      console.log("[ChatClient] Releasing reader lock");
      reader.releaseLock();
    }
  }

  updateToken(token: string): void {
    console.log("[ChatClient] Token updated");
    this.config.token = token;
  }
}

export function createChatClient(baseUrl: string, token: string): ChatClient {
  return new ChatClient({ baseUrl, token });
}
