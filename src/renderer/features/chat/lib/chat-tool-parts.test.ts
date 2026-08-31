import { describe, expect, it } from "bun:test";
import {
  appendToolResultPart,
  compactToolResult,
  formatToolArgsPreview,
  toToolCallPart,
} from "./chat-tool-parts";

describe("compactToolResult", () => {
  it("summarizes array payloads instead of dumping them", () => {
    expect(
      compactToolResult({
        type: "meetings",
        meetings: [{ id: "1" }, { id: "2" }],
      })
    ).toEqual({ preview: "meetings · 2 meetings" });
  });

  it("keeps a result error beside the preview", () => {
    expect(
      compactToolResult({
        type: "provider_result",
        error: "Outlook is not connected",
      })
    ).toMatchObject({ error: "Outlook is not connected" });
  });

  it("never echoes token-like keys", () => {
    const compact = compactToolResult({
      type: "oauth",
      accessToken: "sk-live-secret",
      ok: true,
    });
    expect(compact.preview).toBe("oauth · ok=true");
    expect(JSON.stringify(compact)).not.toContain("sk-live-secret");
  });
});

describe("formatToolArgsPreview", () => {
  it("redacts secret keys and caps the preview", () => {
    const preview = formatToolArgsPreview({
      query: "standup notes",
      accessToken: "sk-live-secret",
    });
    expect(preview).toContain("standup notes");
    expect(preview).not.toContain("sk-live-secret");
  });
});

describe("appendToolResultPart", () => {
  it("attaches a compact preview and skips duplicates", () => {
    const withCall = [toToolCallPart({ id: "c1", name: "getRecentMeetings" })];
    const once = appendToolResultPart(withCall, {
      id: "c1",
      result: { type: "meetings", meetings: [{ id: "m1" }] },
    });
    const twice = appendToolResultPart(once, {
      id: "c1",
      result: { type: "meetings", meetings: [{ id: "m1" }] },
    });

    expect(once).toHaveLength(2);
    expect(twice).toHaveLength(2);
    expect(once[1]).toMatchObject({
      type: "tool_result",
      toolName: "getRecentMeetings",
      resultPreview: "meetings · 1 meetings",
    });
  });
});
