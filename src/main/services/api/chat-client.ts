import { deviceTimeZone, TIME_ZONE_HEADER } from "../../../shared/lib/device-time-zone";
import type {
  ChatStreamEvent,
  ChatRequest,
  ChatMessagePart,
  HomeChatHistoryResponse,
  HomeChatSessionSummary,
  HomeChatSessionMessagesResponse,
  MeetingChatSummary,
  HomeChatSyncMessage,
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
   * The caller owns the AbortController so IPC cancellation can interrupt the
   * request before response headers arrive as well as during body streaming.
   */
  async sendMessage(
    request: ChatRequest,
    onEvent: ChatStreamCallback,
    signal: AbortSignal
  ): Promise<void> {
    const url = `${this.config.baseUrl}/api/chat/stream`;

    const zone = deviceTimeZone();
    const response = await fetch(url, {
      method: "POST",
      headers: zone ? { ...this.headers, [TIME_ZONE_HEADER]: zone } : this.headers,
      // The Mac's time zone, so times the user says are read as local.
      body: JSON.stringify(zone ? { timezone: zone, ...request } : request),
      signal,
    });

    if (!response.ok) {
      const errorText = await this.parseApiError(response);
      console.error("[ChatClient] Request failed:", response.status, errorText);
      throw new Error(errorText);
    }

    await this.processStream(response, onEvent);
  }

  /**
   * Send a chat message with file attachments using JSON with parts array
   * Files are sent as data URLs in the parts array (Vercel AI SDK format)
   * The caller owns the AbortController.
   */
  async sendMessageWithFiles(
    request: ChatRequest,
    fileParts: FilePart[],
    onEvent: ChatStreamCallback,
    signal: AbortSignal
  ): Promise<void> {
    const url = `${this.config.baseUrl}/api/chat/stream`;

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
      scheduleId: request.scheduleId,
      providerType: request.providerType,
      providerContext: request.providerContext,
      history: request.history,
      retrieval: request.retrieval,
      documentContext: request.documentContext,
      clientCapabilities: request.clientCapabilities,
    };

    const response = await fetch(url, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify(body),
      signal,
    });

    if (!response.ok) {
      const errorText = await this.parseApiError(response);
      console.error("[ChatClient] Request failed:", response.status, errorText);
      throw new Error(errorText);
    }

    await this.processStream(response, onEvent);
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

    const processLine = (line: string): boolean => {
      if (line.trim() === "") return false;

      if (line.startsWith("data: ")) {
        try {
          const event = JSON.parse(line.slice(6)) as ChatStreamEvent;
          onEvent(event);
          return event.type === "done" || event.type === "error";
        } catch (parseError) {
          console.warn(
            "[ChatClient] Failed to parse SSE line:",
            line,
            parseError
          );
          return false;
        }
      }

      if (line.startsWith(":")) {
        return false;
      }

      console.warn("[ChatClient] Unexpected SSE line:", line.substring(0, 100));
      return false;
    };

    try {
      while (true) {
        const result = await reader.read();
        if (result.done) {
          break;
        }
        const value = result.value;

        const decoded = decoder.decode(value, { stream: true });
        buffer += decoded;
        const lines = buffer.split("\n");

        buffer = lines.pop() ?? "";

        // Process all complete lines immediately
        for (const line of lines) {
          if (processLine(line)) {
            return;
          }
        }
      }

      // Flush a final SSE frame even when the server closes without a trailing
      // newline. If no terminal frame exists, surface an error so the renderer
      // always clears its streaming/loading state.
      buffer += decoder.decode();
      if (buffer.trim() && processLine(buffer)) {
        return;
      }

      onEvent({
        type: "error",
        error: "Chat stream ended before completion. Please try again.",
      });
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        console.error("[ChatClient] Stream error:", error);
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

  async listHomeSessions(): Promise<HomeChatHistoryResponse> {
    const url = `${this.config.baseUrl}/api/chat/home/sessions`;
    const response = await fetch(url, {
      method: "GET",
      headers: this.headers,
    });

    if (!response.ok) {
      const errorText = await this.parseApiError(response);
      throw new Error(errorText);
    }

    const result = (await response.json()) as {
      sessions: HomeChatSessionSummary[];
      meetingChats?: MeetingChatSummary[];
    };
    return {
      sessions: result.sessions,
      meetingChats: result.meetingChats ?? [],
    };
  }

  async renameHomeSession(sessionId: string, title: string): Promise<void> {
    const url = `${this.config.baseUrl}/api/chat/home/sessions/${encodeURIComponent(sessionId)}`;
    const response = await fetch(url, {
      method: "PATCH",
      headers: {
        ...this.headers,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ title }),
    });

    if (!response.ok) {
      const errorText = await this.parseApiError(response);
      throw new Error(errorText);
    }
  }

  /** Deletes the user's conversation in a meeting's chat tab. */
  async deleteMeetingChat(meetingId: string): Promise<void> {
    const url = `${this.config.baseUrl}/api/chat/home/meeting-chats/${encodeURIComponent(meetingId)}`;
    const response = await fetch(url, {
      method: "DELETE",
      headers: this.headers,
    });

    // Already gone counts as deleted.
    if (!response.ok && response.status !== 404) {
      const errorText = await this.parseApiError(response);
      throw new Error(errorText);
    }
  }

  async getHomeSessionMessages(
    sessionId: string
  ): Promise<HomeChatSessionMessagesResponse> {
    const url = `${this.config.baseUrl}/api/chat/home/sessions/${encodeURIComponent(sessionId)}/messages`;
    const response = await fetch(url, {
      method: "GET",
      headers: this.headers,
    });

    if (!response.ok) {
      const errorText = await this.parseApiError(response);
      throw new Error(errorText);
    }

    return (await response.json()) as HomeChatSessionMessagesResponse;
  }

  async syncHomeSession(
    sessionId: string,
    messages: HomeChatSyncMessage[]
  ): Promise<void> {
    const url = `${this.config.baseUrl}/api/chat/home/sessions/${encodeURIComponent(sessionId)}/sync`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        ...this.headers,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messages }),
    });

    if (!response.ok) {
      const errorText = await this.parseApiError(response);
      throw new Error(errorText);
    }
  }

  /** Deletes the chat and everything the agent learned from it. */
  async deleteHomeSession(sessionId: string): Promise<void> {
    const url = `${this.config.baseUrl}/api/chat/home/sessions/${encodeURIComponent(sessionId)}`;
    const response = await fetch(url, {
      method: "DELETE",
      headers: this.headers,
    });

    // Already gone counts as deleted.
    if (!response.ok && response.status !== 404) {
      const errorText = await this.parseApiError(response);
      throw new Error(errorText);
    }
  }
}

export function createChatClient(baseUrl: string, token: string): ChatClient {
  return new ChatClient({ baseUrl, token });
}
