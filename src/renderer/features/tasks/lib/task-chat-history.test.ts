import { describe, expect, it } from "bun:test";
import { hydrateTaskChatMessages } from "./task-chat-history";

describe("hydrateTaskChatMessages", () => {
  it("restores the file cards a reply made", () => {
    const [user, assistant] = hydrateTaskChatMessages([
      {
        role: "user",
        content: "Make a PDF of this task",
        createdAt: "2026-10-27T10:00:00.000Z",
      },
      {
        role: "assistant",
        content: "Here is the PDF.",
        createdAt: "2026-10-27T10:01:00.000Z",
        artifacts: [
          {
            type: "generated_artifact",
            artifactId: "art_abc",
            kind: "pdf",
            title: "Task brief",
            version: 2,
            mimeType: "application/pdf",
          },
        ],
      },
    ]);

    expect(user.artifacts).toBeUndefined();
    expect(assistant.assistantParts).toBeUndefined();
    expect(assistant.content).toBe("Here is the PDF.");
    expect(assistant.artifacts).toEqual([
      expect.objectContaining({
        id: "generated-art_abc",
        type: "generated_file",
        status: "complete",
        data: expect.objectContaining({
          artifactId: "art_abc",
          kind: "pdf",
          title: "Task brief",
          version: 2,
        }),
      }),
    ]);
  });

  it("keeps a plain reply as one text part", () => {
    const [assistant] = hydrateTaskChatMessages([
      {
        role: "assistant",
        content: "Done.",
        createdAt: "2026-10-27T10:01:00.000Z",
      },
    ]);

    expect(assistant.artifacts).toBeUndefined();
    expect(assistant.assistantParts).toEqual([
      { id: "part-text-persisted-0", type: "text_chunk", text: "Done." },
    ]);
  });
});
