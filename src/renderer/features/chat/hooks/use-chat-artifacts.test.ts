import { describe, expect, it } from "bun:test";
import type { Artifact } from "@renderer/features/chat/components/types";
import { mergeCompletedToolResultArtifact } from "./use-chat-artifacts";

const previousNotionArtifact: Artifact = {
  id: "call-1",
  type: "notion_page_preview",
  status: "complete",
  toolName: "prepareUpdateNotionPage",
  data: {
    type: "notion_page_preview",
    pendingId: "pending-1",
    requiresConfirmation: true,
    confirmationState: "pending",
  },
};

describe("mergeCompletedToolResultArtifact", () => {
  it("replaces an earlier completed action artifact with the same pendingId", () => {
    const artifacts: Artifact[] = [
      previousNotionArtifact,
      {
        id: "call-2",
        type: "notion_page_preview",
        status: "loading",
        toolName: "prepareUpdateNotionPage",
      },
    ];

    const merged = mergeCompletedToolResultArtifact({
      artifacts,
      toolResultId: "call-2",
      normalizedResult: {
        type: "notion_page_preview",
        pendingId: "pending-1",
        requiresConfirmation: true,
        confirmationState: "pending",
      },
      defaultExpanded: false,
    });

    expect(merged.map((artifact) => artifact.id)).toEqual(["call-2"]);
    expect(merged[0]).toMatchObject({
      id: "call-2",
      status: "complete",
      data: {
        pendingId: "pending-1",
      },
    });
  });

  it("keeps distinct pending actions", () => {
    const artifacts: Artifact[] = [
      previousNotionArtifact,
      {
        id: "call-2",
        type: "notion_page_preview",
        status: "loading",
        toolName: "prepareUpdateNotionPage",
      },
    ];

    const merged = mergeCompletedToolResultArtifact({
      artifacts,
      toolResultId: "call-2",
      normalizedResult: {
        type: "notion_page_preview",
        pendingId: "pending-2",
        requiresConfirmation: true,
        confirmationState: "pending",
      },
      defaultExpanded: false,
    });

    expect(merged.map((artifact) => artifact.id)).toEqual([
      "call-1",
      "call-2",
    ]);
  });
});
