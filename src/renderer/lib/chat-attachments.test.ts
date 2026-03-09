import { describe, expect, it } from "bun:test";
import {
  buildAttachmentContext,
  buildAttachmentMessage,
} from "./chat-attachments";

describe("chat attachments", () => {
  it("returns empty context when no text files", () => {
    expect(buildAttachmentContext([])).toBe("");
  });

  it("formats text file content into a single context string", () => {
    const result = buildAttachmentContext([
      { name: "notes.md", content: "# Title" },
      { name: "details.txt", content: "Line 1\nLine 2" },
    ]);

    expect(result).toContain("notes.md");
    expect(result).toContain("# Title");
    expect(result).toContain("details.txt");
    expect(result).toContain("Line 1");
  });

  it("keeps message when there is no attachment context", () => {
    expect(buildAttachmentMessage("Hello", "", 2000)).toBe("Hello");
  });

  it("truncates when combined length exceeds max", () => {
    const message = "Hello";
    const context = "\n\n---\nAttachment\n" + "A".repeat(50);
    const result = buildAttachmentMessage(message, context, 40);

    expect(result.startsWith(message)).toBe(true);
    expect(result.includes("Attachment content truncated")).toBe(true);
    expect(result.length).toBeLessThanOrEqual(40);
  });
});
