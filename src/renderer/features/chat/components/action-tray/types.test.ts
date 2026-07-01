import { shouldSuppressInlineChatActionArtifact } from "./types";

describe("chat action tray artifact suppression", () => {
  it("keeps connect prompts inline instead of promoting them to the action tray", () => {
    expect(
      shouldSuppressInlineChatActionArtifact({
        type: "connect_prompt",
        toolName: "getMyTasks",
        status: "complete",
        data: {
          type: "connect_prompt",
          notConnected: true,
          integrationType: "linear",
          integrationName: "Linear",
          reason: "not_connected",
          requiredAction: "connect",
          toolName: "getMyTasks",
          message: "Connect Linear to continue.",
        },
      })
    ).toBe(false);
  });

  it("keeps legacy not-connected preview artifacts inline", () => {
    expect(
      shouldSuppressInlineChatActionArtifact({
        type: "task_preview",
        toolName: "prepareCreateTask",
        status: "complete",
        data: {
          type: "task_preview",
          pendingId: "pending-1",
          notConnected: true,
          providerType: "LINEAR",
        },
      })
    ).toBe(false);
  });
});
