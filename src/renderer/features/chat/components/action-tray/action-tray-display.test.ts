import { describe, expect, it } from "bun:test";
import type { Artifact } from "@renderer/features/chat/components/types";
import { getReviewArtifactPresentation } from "./action-tray-display";

function bulkArtifact(providerType?: string): Artifact {
  return {
    id: `tool-bulk-${providerType ?? "none"}`,
    type: "bulk_task_preview",
    status: "complete",
    toolName: "prepareBulkCreateTasks",
    data: {
      type: "bulk_task_preview",
      action: "create",
      pendingId: "pending-bulk",
      providerType,
      tasks: [{ title: "Fix pricing" }, { title: "Clarify waitlist" }],
      count: 2,
      requiresConfirmation: true,
    },
  };
}

describe("getReviewArtifactPresentation task badges", () => {
  it("names the provider the tasks go to", () => {
    expect(getReviewArtifactPresentation(bulkArtifact("COLLABUTE"))?.badge).toBe(
      "Collabute tasks"
    );
    expect(getReviewArtifactPresentation(bulkArtifact("LINEAR"))?.badge).toBe(
      "Linear tasks"
    );
  });

  it("falls back to a neutral badge when the provider is missing or unknown", () => {
    expect(getReviewArtifactPresentation(bulkArtifact())?.badge).toBe("Tasks");
    expect(getReviewArtifactPresentation(bulkArtifact("FOO"))?.badge).toBe("Tasks");
  });
});
