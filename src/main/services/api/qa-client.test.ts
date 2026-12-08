import { describe, expect, it } from "bun:test";
import type { QAStreamEvent } from "../../../shared/types";
import { QAClient } from "./qa-client";

type TestableQAClient = {
  processStream(
    response: Response,
    onEvent: (event: QAStreamEvent) => void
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

function createClient(): TestableQAClient {
  return new QAClient({
    baseUrl: "https://example.test",
    token: "test-token",
  }) as unknown as TestableQAClient;
}

describe("QAClient SSE completion", () => {
  it("processes a terminal frame that has no trailing newline", async () => {
    const events: QAStreamEvent[] = [];

    await createClient().processStream(
      createStreamResponse([
        'data: {"type":"chunk","content":"Complete"}\n\n',
        'data: {"type":"done"}',
      ]),
      (event) => events.push(event)
    );

    expect(events).toEqual([
      { type: "chunk", content: "Complete" },
      { type: "done" },
    ] as QAStreamEvent[]);
  });

  it("emits an error when the stream closes without a terminal event", async () => {
    const events: QAStreamEvent[] = [];

    await createClient().processStream(
      createStreamResponse(['data: {"type":"chunk","content":"Partial"}\n\n']),
      (event) => events.push(event)
    );

    expect(events).toEqual([
      { type: "chunk", content: "Partial" },
      {
        type: "error",
        error: "Q&A stream ended before completion. Please try again.",
      },
    ] as QAStreamEvent[]);
  });

  it("does not add an error after a normal done event", async () => {
    const events: QAStreamEvent[] = [];

    await createClient().processStream(
      createStreamResponse([
        'data: {"type":"chunk","content":"Answer"}\n\n',
        'data: {"type":"done"}\n\n',
      ]),
      (event) => events.push(event)
    );

    expect(events.map((event) => event.type)).toEqual(["chunk", "done"]);
  });
});
