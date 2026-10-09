import {
  isResolvedReviewArtifact,
  shouldSuppressInlineChatActionArtifact,
} from "./types";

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
          message: "I can help with that, but Linear isn't connected yet. Connect it and I'll continue.",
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

  it("keeps a pending company-brain approval inline in the thread", () => {
    expect(
      shouldSuppressInlineChatActionArtifact({
        type: "company_brain_preview",
        toolName: "prepareCompanyBrainIngestion",
        status: "complete",
        data: {
          type: "company_brain_preview",
          pendingId: "pending-brain-1",
          action: "ingest",
          source: { title: "Planning transcript" },
          requiresConfirmation: true,
        },
      })
    ).toBe(false);
  });
});

describe("isResolvedReviewArtifact", () => {
  it("is false while a review artifact is still pending", () => {
    expect(
      isResolvedReviewArtifact({
        type: "notion_page_preview",
        status: "complete",
        data: { pendingId: "pending-1", confirmationState: "pending" },
      })
    ).toBe(false);
  });

  it("is true once a review artifact has been confirmed", () => {
    expect(
      isResolvedReviewArtifact({
        type: "notion_page_preview",
        status: "complete",
        data: { pendingId: "pending-1", confirmationState: "done" },
      })
    ).toBe(true);
  });

  it("is true once a review artifact has been cancelled", () => {
    expect(
      isResolvedReviewArtifact({
        type: "task_preview",
        status: "complete",
        data: { pendingId: "pending-1", confirmationState: "cancelled" },
      })
    ).toBe(true);
  });

  it("is true once a company-brain confirmation has completed", () => {
    expect(
      isResolvedReviewArtifact({
        type: "company_brain_preview",
        status: "complete",
        data: {
          pendingId: "pending-brain-1",
          confirmationState: "done",
        },
      })
    ).toBe(true);
  });

  it("is false for artifact types that were never suppressed inline", () => {
    expect(
      isResolvedReviewArtifact({
        type: "meetings",
        status: "complete",
        data: { pendingId: "pending-1", confirmationState: "done" },
      })
    ).toBe(false);
  });

  it("is false without a pendingId", () => {
    expect(
      isResolvedReviewArtifact({
        type: "notion_page_preview",
        status: "complete",
        data: { confirmationState: "done" },
      })
    ).toBe(false);
  });
});
