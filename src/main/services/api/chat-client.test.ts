import { describe, expect, it } from "bun:test";
import { TIME_ZONE_HEADER } from "../../../shared/lib/device-time-zone";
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


describe("ChatClient document references", () => {
  it("preserves source exclusions and automatic search settings when sending other attachments", async () => {
    const originalFetch = globalThis.fetch;
    let body: { documentContext?: unknown; parts?: unknown[] } = {};
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      body = JSON.parse(String(init?.body));
      return createStreamResponse(['data: {"type":"done"}\n\n']);
    }) as typeof fetch;
    try {
      const documentContext = { selectedIds: ["doc-1"], excludedIds: ["doc-2"], automatic: false };
      await new ChatClient({ baseUrl: "https://example.test", token: "token" }).sendMessageWithFiles(
        { message: "Read these", documentContext, retrieval: {} as never },
        [{ type: "file", filename: "image.png", mediaType: "image/png", url: "data:image/png;base64,AA==" }],
        () => {}, new AbortController().signal,
      );
      expect(body.documentContext).toEqual(documentContext);
      expect(body.parts).toHaveLength(2);
    } finally { globalThis.fetch = originalFetch; }
  });

  it("preserves timezone header, timezone body field, and selection when sending with files", async () => {
    const originalFetch = globalThis.fetch;
    let body: { timezone?: string; selection?: unknown } = {};
    let headers: Record<string, string> = {};
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      body = JSON.parse(String(init?.body));
      headers = (init?.headers ?? {}) as Record<string, string>;
      return createStreamResponse(['data: {"type":"done"}\n\n']);
    }) as typeof fetch;
    try {
      const selection = { pendingId: "p-1", optionId: "opt-1" };
      await new ChatClient({ baseUrl: "https://example.test", token: "token" }).sendMessageWithFiles(
        { message: "Apply this", selection, retrieval: {} as never },
        [{ type: "file", filename: "doc.pdf", mediaType: "application/pdf", url: "data:application/pdf;base64,AA==" }],
        () => {},
        new AbortController().signal,
      );
      expect(body.selection).toEqual(selection);
      expect(typeof body.timezone).toBe("string");
      expect(headers[TIME_ZONE_HEADER]).toBe(body.timezone);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
