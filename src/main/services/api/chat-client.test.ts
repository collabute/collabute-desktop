import { describe, expect, it } from "bun:test";
import type { ChatStreamEvent } from "../../../shared/types";
import { ChatClient } from "./chat-client";

type TestableChatClient = {
  processStream(
    response: Response,
    onEvent: (event: ChatStreamEvent) => void
  ): Promise<void>;
};

function createStreamResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    })
  );
}

function createClient(): TestableChatClient {
  return new ChatClient({
    baseUrl: "https://example.test",
    token: "test-token",
  }) as unknown as TestableChatClient;
}

describe("ChatClient SSE completion", () => {
  it("processes a terminal frame that has no trailing newline", async () => {
    const events: ChatStreamEvent[] = [];

    await createClient().processStream(
      createStreamResponse([
        'data: {"type":"chunk","content":"Complete"}\n\n',
        'data: {"type":"done","content":"conv_1"}',
      ]),
      (event) => events.push(event)
    );

    expect(events).toEqual([
      { type: "chunk", content: "Complete" },
      { type: "done", content: "conv_1" },
    ]);
  });

  it("emits an error when the stream closes without a terminal event", async () => {
    const events: ChatStreamEvent[] = [];

    await createClient().processStream(
      createStreamResponse(['data: {"type":"chunk","content":"Partial"}\n\n']),
      (event) => events.push(event)
    );

    expect(events).toEqual([
      { type: "chunk", content: "Partial" },
      {
        type: "error",
        error: "Chat stream ended before completion. Please try again.",
      },
    ]);
  });

  it("uses the caller signal so cancellation can stop a request before headers", async () => {
    const originalFetch = globalThis.fetch;
    const controller = new AbortController();
    let receivedSignal: AbortSignal | null = null;

    globalThis.fetch = ((
      _input: RequestInfo | URL,
      init?: RequestInit
    ): Promise<Response> => {
      receivedSignal = init?.signal as AbortSignal;
      return new Promise((_resolve, reject) => {
        receivedSignal?.addEventListener(
          "abort",
          () =>
            reject(new DOMException("The operation was aborted", "AbortError")),
          { once: true }
        );
      });
    }) as typeof fetch;

    try {
      const client = new ChatClient({
        baseUrl: "https://example.test",
        token: "test-token",
      });
      const request = client.sendMessage(
        { message: "Hello", retrieval: {} as never },
        () => {},
        controller.signal
      );

      controller.abort();

      await expect(request).rejects.toMatchObject({ name: "AbortError" });
      expect(receivedSignal).toBe(controller.signal);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
