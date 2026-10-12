import { describe, expect, it } from "bun:test";
import type { ChatArtifactStreamUpdate } from "@shared/types/artifacts";
import type {
  ChatMessage,
  GeneratedFileArtifactData,
} from "@renderer/features/chat/components/types";
import { applyChatStreamEvent } from "./chat-stream-apply";
import { buildAssistantTimeline } from "./assistant-timeline";
import {
  buildLoadedHomeChatMessages,
  buildPersistableHomeChatMessages,
} from "./home-chat-persistence";
import {
  applyArtifactStreamUpdate,
  buildGeneratedArtifactDisplayParts,
  mergeArtifactStreamUpdate,
  restoreGeneratedArtifact,
} from "./generated-file-artifacts";

function assistant(artifacts: ChatMessage["artifacts"] = []): ChatMessage {
  return {
    id: "assistant-1",
    role: "assistant",
    content: "",
    timestamp: 1,
    artifacts,
  };
}

function update(
  overrides: Partial<ChatArtifactStreamUpdate> = {}
): ChatArtifactStreamUpdate {
  return {
    toolCallId: "call-1",
    kind: "html",
    title: "Q3 one-pager",
    version: 1,
    status: "generating",
    ...overrides,
  };
}

function dataOf(messages: ChatMessage[]): GeneratedFileArtifactData {
  return messages[0]?.artifacts?.[0]?.data as GeneratedFileArtifactData;
}

describe("mergeArtifactStreamUpdate", () => {
  it("appends deltas into the live source", () => {
    const first = mergeArtifactStreamUpdate(
      undefined,
      update({ delta: "<h1>" })
    );
    const second = mergeArtifactStreamUpdate(
      first,
      update({ artifactId: "art_1", delta: "Hi</h1>" })
    );

    expect(second.source).toBe("<h1>Hi</h1>");
    expect(second.artifactId).toBe("art_1");
    expect(second.status).toBe("generating");
  });

  it("keeps the artifact id once known and restarts on a new version", () => {
    const first = mergeArtifactStreamUpdate(
      undefined,
      update({ artifactId: "art_1", delta: "old" })
    );
    const next = mergeArtifactStreamUpdate(
      first,
      update({ version: 2, delta: "new" })
    );

    expect(next.artifactId).toBe("art_1");
    expect(next.source).toBe("new");
    expect(next.version).toBe(2);
  });

  it("records the error on failure", () => {
    const failed = mergeArtifactStreamUpdate(
      undefined,
      update({ status: "error", error: "Timed out" })
    );
    expect(failed.status).toBe("error");
    expect(failed.error).toBe("Timed out");
  });
});

describe("artifact stream events", () => {
  it("starts the card with the kind and title from the tool_call arguments", () => {
    const messages = applyChatStreamEvent([assistant()], "assistant-1", {
      type: "tool_call",
      toolCall: {
        id: "call-1",
        name: "createArtifact",
        arguments: { kind: "docx", title: "Interview guide", brief: "…" },
      },
    });
    expect(dataOf(messages)).toMatchObject({
      toolCallId: "call-1",
      kind: "docx",
      title: "Interview guide",
      status: "generating",
    });
  });

  it("fills the card the tool_call created, then completes it on tool_result", () => {
    let messages = applyChatStreamEvent([assistant()], "assistant-1", {
      type: "tool_call",
      toolCall: { id: "call-1", name: "createArtifact" },
    });
    expect(messages[0]?.artifacts?.[0]).toMatchObject({
      id: "call-1",
      type: "generated_file",
      status: "loading",
    });

    for (const delta of ["<p>", "Hello", "</p>"]) {
      messages = applyChatStreamEvent(messages, "assistant-1", {
        type: "artifact",
        artifact: update({ artifactId: "art_1", delta }),
      });
    }
    expect(dataOf(messages).source).toBe("<p>Hello</p>");
    expect(messages[0]?.artifacts?.[0]?.status).toBe("loading");

    messages = applyChatStreamEvent(messages, "assistant-1", {
      type: "tool_result",
      toolResult: {
        id: "call-1",
        name: "createArtifact",
        result: {
          artifactId: "art_1",
          kind: "pdf",
          title: "Q3 report",
          version: 1,
          mimeType: "application/pdf",
          sizeBytes: 2048,
          status: "ready",
          hasFile: false,
        } as never,
      },
    });

    expect(messages[0]?.artifacts?.[0]?.status).toBe("complete");
    expect(dataOf(messages)).toMatchObject({
      artifactId: "art_1",
      kind: "pdf",
      title: "Q3 report",
      status: "ready",
      hasFile: false,
      sizeBytes: 2048,
      // The streamed source survives the summary.
      source: "<p>Hello</p>",
    });
  });

  it("creates the card when the artifact event arrives before tool_call", () => {
    const messages = applyArtifactStreamUpdate(
      [assistant()],
      "assistant-1",
      update({ delta: "# Title", kind: "docx" })
    );
    expect(messages[0]?.artifacts).toHaveLength(1);
    expect(messages[0]?.artifacts?.[0]).toMatchObject({
      id: "call-1",
      type: "generated_file",
      toolName: "createArtifact",
      status: "loading",
    });
    expect(dataOf(messages).source).toBe("# Title");
  });

  it("ignores events for other assistant messages and unknown kinds", () => {
    const original = [assistant()];
    expect(
      applyArtifactStreamUpdate(original, "assistant-2", update())
    ).toEqual(original);
    expect(
      applyArtifactStreamUpdate(
        original,
        "assistant-1",
        update({ kind: "xlsx" as never })
      )
    ).toBe(original);
  });

  it("marks the card failed on an error summary or a malformed result", () => {
    const started = applyChatStreamEvent([assistant()], "assistant-1", {
      type: "tool_call",
      toolCall: { id: "call-1", name: "createArtifact" },
    });

    const errored = applyChatStreamEvent(started, "assistant-1", {
      type: "tool_result",
      toolResult: {
        id: "call-1",
        result: {
          artifactId: "art_1",
          kind: "image",
          title: "Logo",
          version: 1,
          mimeType: "image/png",
          sizeBytes: null,
          status: "error",
          error: "Image model unavailable",
          hasFile: false,
        } as never,
      },
    });
    expect(errored[0]?.artifacts?.[0]).toMatchObject({
      status: "error",
      error: "Image model unavailable",
    });

    const malformed = applyChatStreamEvent(started, "assistant-1", {
      type: "tool_result",
      toolResult: {
        id: "call-1",
        result: { type: "tool_error", error: "boom" },
      },
    });
    expect(malformed[0]?.artifacts?.[0]).toMatchObject({
      type: "generated_file",
      status: "error",
      error: "boom",
    });
  });

  it("shows the card in the timeline while it is still loading", () => {
    const messages = applyChatStreamEvent([assistant()], "assistant-1", {
      type: "tool_call",
      toolCall: { id: "call-1", name: "createArtifact" },
    });
    const items = buildAssistantTimeline(
      [
        {
          id: "p1",
          type: "tool_call",
          toolCallId: "call-1",
          toolName: "createArtifact",
        },
      ],
      messages[0]?.artifacts ?? []
    );
    expect(items.map((item) => item.kind)).toEqual(["artifact"]);
  });
});

describe("generated artifact history", () => {
  const part = {
    type: "generated_artifact" as const,
    artifactId: "art_9",
    kind: "docx" as const,
    title: "Offer letter",
    version: 2,
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  };

  it("restores a complete card from a display part", () => {
    expect(restoreGeneratedArtifact(part)).toEqual({
      id: "generated-art_9",
      type: "generated_file",
      status: "complete",
      toolName: "createArtifact",
      data: {
        artifactId: "art_9",
        kind: "docx",
        title: "Offer letter",
        version: 2,
        status: "ready",
        mimeType: part.mimeType,
      },
    });
    expect(
      restoreGeneratedArtifact({ ...part, kind: "pptx" as never })
    ).toBeUndefined();
  });

  it("rebuilds cards when a session loads", () => {
    const [message] = buildLoadedHomeChatMessages([
      {
        id: "m1",
        role: "assistant",
        content: "Here is the letter.",
        displayParts: [part],
        createdAt: "2026-10-12T10:00:00.000Z",
      },
    ]);
    expect(message?.artifacts).toHaveLength(1);
    expect(message?.artifacts?.[0]?.type).toBe("generated_file");
  });

  it("persists only finished files, round-tripping through sync", () => {
    const ready = restoreGeneratedArtifact(part)!;
    const generating = {
      ...ready,
      id: "call-2",
      status: "loading" as const,
      data: {
        ...(ready.data as object),
        artifactId: "art_10",
        status: "generating",
      },
    };
    const message: ChatMessage = {
      ...assistant([ready, generating]),
      content: "Done.",
    };

    expect(buildGeneratedArtifactDisplayParts(message)).toEqual([part]);
    expect(
      buildGeneratedArtifactDisplayParts({ ...message, role: "user" })
    ).toEqual([]);

    const [synced] = buildPersistableHomeChatMessages([message], {});
    expect(synced?.displayParts).toEqual([part]);
  });
});
