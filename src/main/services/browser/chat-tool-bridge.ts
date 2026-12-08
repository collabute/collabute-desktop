import type { ChatRequest, ChatStreamEvent } from "../../../shared/types";
import type { ClientCapabilities, ClientToolCall, ClientToolResult } from "../../../shared/types/browser";
import type { FetchWithAuthRetry } from "../../lib/fetch-with-auth-retry";
import { MAC_CLIENT_CAPABILITY, macControlAvailable } from "../mac-control/availability";
import type { BrowserService } from "./browser-service";
import type { ClientToolExecutor } from "./client-tool-executor";

interface ChatToolBridgeDeps {
  executor: Pick<ClientToolExecutor, "execute">;
  service: Pick<BrowserService, "hasWindow" | "getState" | "isPaneVisible">;
  isEnabled: () => boolean;
  fetchWithAuth: FetchWithAuthRetry;
  baseUrl: () => string;
  keepaliveMs?: number;
  /** Flow can control this Mac; defaults to the app's own probe. */
  macControl?: () => boolean;
}

/** One chat stream's view of client tool calls. */
export interface ClientToolStream {
  /** Call with every stream event before forwarding it to the renderer. */
  onEvent: (event: ChatStreamEvent) => void;
  /**
   * The stream finished (done, error, or abort). Stops its in-flight calls and
   * cancels their pending reviews: the server is no longer waiting.
   */
  end: () => void;
}

// Under the renderer's 90s stall watchdog, with room to spare.
const KEEPALIVE_MS = 20_000;
// The gateway's JSON body limit is ~100KB; stay under it.
export const MAX_RESULT_BYTES = 90_000;
const TRUNCATION_NOTE = "\n(truncated: result size limit)";

const byteLength = (value: unknown): number => Buffer.byteLength(JSON.stringify(value), "utf8");

/**
 * Keeps a tool result under `maxBytes` serialized by shortening its
 * snapshot/markdown text. Falls back to an INTERNAL error if that isn't enough.
 */
export function capResultSize(result: ClientToolResult, maxBytes = MAX_RESULT_BYTES): ClientToolResult {
  if (byteLength(result) <= maxBytes) return result;
  if (result.ok && result.result && typeof result.result === "object") {
    const payload = { ...(result.result as Record<string, unknown>) };
    const key = (["snapshot", "markdown"] as const).find((k) => typeof payload[k] === "string");
    if (key) {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const text = payload[key] as string;
        const excess = byteLength({ ...result, result: payload }) - maxBytes;
        if (excess <= 0) break;
        // JSON escaping and multi-byte characters: cut generously.
        const keep = Math.max(0, text.length - Math.ceil(excess * 1.2) - TRUNCATION_NOTE.length - 64);
        payload[key] = text.slice(0, keep) + TRUNCATION_NOTE;
        payload.truncated = true;
      }
      const capped: ClientToolResult = { ...result, result: payload };
      if (byteLength(capped) <= maxBytes) return capped;
    }
  }
  return {
    callId: result.callId,
    ok: false,
    error: { code: "INTERNAL", message: "The browser result was too large to send." },
  };
}

/**
 * Glue between the chat SSE stream and the browser executor:
 * - adds `clientCapabilities.browser` to outgoing chat requests when the
 *   browserAgentEnabled preference is on, and `clientCapabilities.mac` when
 *   Flow can control this Mac, keeping any other capability fields;
 * - runs `client_tool_call` events without blocking the SSE read loop and
 *   POSTs each result to /api/chat/client-tool-result;
 * - while calls are in flight, emits keepalives so the renderer's stall
 *   watchdog doesn't cancel a stream that is waiting on the user.
 */
export class ChatToolBridge {
  constructor(private readonly deps: ChatToolBridgeDeps) {}

  decorateRequest(request: ChatRequest): ChatRequest {
    // Only the main process decides browser and mac; never trust a renderer value for them.
    const { clientCapabilities: given, ...rest } = request;
    const { browser: _browser, mac: _mac, ...others } = given ?? {};
    const capabilities: ClientCapabilities = { ...others };
    if (this.deps.isEnabled() && this.deps.service.hasWindow()) {
      const state = this.deps.service.getState();
      const active = state.tabs.find((tab) => tab.tabId === state.activeTabId);
      capabilities.browser = {
        version: 1,
        activeTab: active ? { tabId: active.tabId, url: active.url, title: active.title } : null,
        paneOpen: this.deps.service.isPaneVisible(),
      };
    }
    if ((this.deps.macControl ?? macControlAvailable)()) capabilities.mac = MAC_CLIENT_CAPABILITY;
    return Object.keys(capabilities).length > 0 ? { ...rest, clientCapabilities: capabilities } : rest;
  }

  /**
   * Starts watching one chat stream. `signal` is the chat request's abort
   * signal; `onKeepalive` forwards a keepalive to the renderer.
   */
  observe(initialConversationId: string, signal: AbortSignal, onKeepalive: () => void): ClientToolStream {
    let conversationId = initialConversationId;
    const stream = new AbortController();
    const abortStream = () => stream.abort();
    if (signal.aborted) abortStream();
    else signal.addEventListener("abort", abortStream, { once: true });

    let inflight = 0;
    let keepalive: ReturnType<typeof setInterval> | null = null;
    const stopKeepalive = () => {
      if (keepalive) clearInterval(keepalive);
      keepalive = null;
    };

    const run = async (call: ClientToolCall) => {
      inflight += 1;
      if (!keepalive) {
        keepalive = setInterval(() => {
          if (!stream.signal.aborted) onKeepalive();
        }, this.deps.keepaliveMs ?? KEEPALIVE_MS);
      }
      let result: ClientToolResult;
      try {
        result = await this.deps.executor.execute(call, { conversationId, signal: stream.signal });
      } catch (error) {
        result = {
          callId: call.callId,
          ok: false,
          error: { code: "INTERNAL", message: error instanceof Error ? error.message : String(error) },
        };
      } finally {
        inflight -= 1;
        if (inflight === 0) stopKeepalive();
      }
      // A finished or cancelled stream has nobody waiting for the result.
      if (stream.signal.aborted) return;
      await this.postResult(result);
    };

    return {
      onEvent: (event) => {
        if (event.type === "conversation_id" && event.conversationId) {
          conversationId = event.conversationId;
          return;
        }
        if (event.type === "client_tool_call" && event.clientToolCall?.callId) {
          void run(event.clientToolCall);
        }
      },
      end: () => {
        signal.removeEventListener("abort", abortStream);
        stopKeepalive();
        stream.abort();
      },
    };
  }

  private async send(result: ClientToolResult): Promise<number> {
    const response = await this.deps.fetchWithAuth(
      `${this.deps.baseUrl()}/api/chat/client-tool-result`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result),
      }
    );
    return response.status;
  }

  private async postResult(original: ClientToolResult): Promise<void> {
    let result = capResultSize(original);
    let fellBack = false;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      let status: number | null = null;
      try {
        status = await this.send(result);
      } catch (error) {
        console.warn("[Browser] Tool result post failed:", error);
      }
      if (status !== null) {
        // 404: expired or the run ended; 409: already answered. Nothing to do.
        if ((status >= 200 && status < 300) || status === 404 || status === 409) {
          if (status >= 300) console.warn("[Browser] Tool result not accepted:", status, result.callId);
          return;
        }
        if (status < 500) {
          // Rejected (e.g. 413): send a small error once so the server's
          // waiting tool call ends instead of timing out.
          if (fellBack) {
            console.warn("[Browser] Tool result fallback rejected:", status, result.callId);
            return;
          }
          fellBack = true;
          result = {
            callId: original.callId,
            ok: false,
            error: { code: "INTERNAL", message: `The desktop couldn't deliver this result (HTTP ${status}).` },
          };
          attempt -= 1;
          continue;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
}
