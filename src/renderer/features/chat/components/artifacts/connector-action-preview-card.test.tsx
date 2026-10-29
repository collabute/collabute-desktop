import { describe, expect, it, mock } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  Artifact,
  ConnectorActionPreviewArtifactData,
} from "@renderer/features/chat/components/types";
import { getPendingChatActions } from "@renderer/features/chat/components/action-tray";
import { ArtifactRenderer } from "./artifact-renderer";
import {
  createConnectorActionHandlers,
  linkedActionItemTitle,
} from "./connector-action-preview-card";

// The shape collabute-meeting-service#186 returns from prepare_linear_<tool>.
function preview(
  overrides: Partial<ConnectorActionPreviewArtifactData> = {}
): ConnectorActionPreviewArtifactData {
  return {
    type: "connector_action_preview",
    pendingId: "pending-linear-1",
    provider: "linear",
    providerName: "Linear",
    toolName: "linear.create_issue",
    title: "Create a new issue in Linear",
    arguments: {
      title: "Fix login redirect",
      team: "ENG",
      priority: 2,
      labels: ["bug", "auth"],
      description: "Users land on a blank page after\nsigning in with Google.",
      estimate: null,
      triage: false,
      links: [{ url: "https://example.com", title: "Report" }],
    },
    requiresConfirmation: true,
    ...overrides,
  };
}

function artifact(data: ConnectorActionPreviewArtifactData): Artifact {
  return {
    id: "tool-linear-1",
    type: "connector_action_preview",
    status: "complete",
    toolName: "prepare_linear_create_issue",
    data: data as unknown as Artifact["data"],
  };
}

const confirm = mock(async () => ({ success: true }));

function render(data: ConnectorActionPreviewArtifactData) {
  return renderToStaticMarkup(
    <ArtifactRenderer artifact={artifact(data)} onConfirmAction={confirm} />
  );
}

describe("ConnectorActionPreviewCard", () => {
  it("shows the provider, a readable action and the arguments as a list", () => {
    const html = render(preview());

    expect(html).toContain("Linear");
    expect(html).toContain("Create issue");
    expect(html).toContain("Fix login redirect");
    expect(html).toContain("Create a new issue in Linear");
    expect(html).toContain("data-connector-arguments");
    expect(html).toContain("<dt");
    // Simple values read as text, not JSON.
    expect(html).toContain("ENG");
    expect(html).toContain("High");
    expect(html).toContain("bug, auth");
    expect(html).toContain("No");
    expect(html).not.toContain("[&quot;bug&quot;");
    expect(html).toContain("Users land on a blank page after");
    // Empty values are left out; only nested objects fall back to JSON.
    expect(html).not.toContain("Estimate");
    expect(html).toContain("Links");
  });

  it("offers Confirm and Cancel, and no edit fields", () => {
    const html = render(preview());

    expect(html).toContain("Confirm");
    expect(html).toContain("Cancel");
    expect(html).not.toContain("<input");
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("Edit");
  });

  it("falls back to the action name when there's no title argument", () => {
    const html = render(
      preview({
        toolName: "linear.create_comment",
        arguments: { issueId: "ENG-42", body: "Shipped in 1.4" },
      })
    );

    expect(html).toContain("Add comment");
    expect(html).toContain("ENG-42");
    expect(html).toContain("Shipped in 1.4");
  });

  it("shows the outcome after confirming or cancelling", () => {
    expect(
      render(
        preview({
          confirmationState: "done",
          confirmationResult: {
            type: "connector_action_executed",
            success: true,
            url: "https://linear.app/acme/issue/ENG-42",
          },
        })
      )
    ).toContain("Done in Linear.");
    expect(
      render(
        preview({
          confirmationState: "done",
          confirmationResult: { success: false, error: "Team not found" },
        })
      )
    ).toContain("Team not found");
    expect(render(preview({ confirmationState: "cancelled" }))).toContain(
      "Nothing was changed in Linear."
    );
  });

  it("confirms and cancels through the shared path without modifications", async () => {
    const onConfirm = mock(async () => ({ success: true }));
    const errors: Array<string | null> = [];
    const { handleConfirm, handleCancel } = createConnectorActionHandlers({
      pendingId: "pending-linear-1",
      providerName: "Linear",
      onConfirm,
      setError: (message) => errors.push(message),
    });

    await handleConfirm();
    await handleCancel();

    expect(onConfirm.mock.calls).toEqual([
      ["pending-linear-1", true],
      ["pending-linear-1", false],
    ]);
    expect(errors).toEqual([null]);
  });

  it("shows a failed confirm on the card", async () => {
    const errors: Array<string | null> = [];
    const { handleConfirm } = createConnectorActionHandlers({
      pendingId: "pending-linear-1",
      providerName: "Linear",
      onConfirm: async () => ({ success: false }),
      setError: (message) => errors.push(message),
    });

    await handleConfirm();

    expect(errors).toEqual([null, "Couldn't finish this in Linear."]);
  });

  it("joins the action tray with Confirm", () => {
    const [action] = getPendingChatActions([
      { id: "m1", role: "assistant", artifacts: [artifact(preview())] },
    ] as Parameters<typeof getPendingChatActions>[0]);

    expect(action).toMatchObject({
      kind: "review_artifact",
      pendingId: "pending-linear-1",
      title: "Fix login redirect",
      description: "Create issue",
      badge: "Linear",
      approveLabel: "Confirm",
    });
  });
});

describe("ConnectorActionPreviewCard linked action item", () => {
  it("says which meeting action item the confirm also marks as filed", () => {
    const html = render(
      preview({ linkedActionItem: { id: "act_1", title: "Ship the login fix" } })
    );
    expect(html).toContain("Also marks the meeting action item “Ship the login fix” as filed.");
  });

  it("shows no linked-item line when the server sent none", () => {
    expect(render(preview())).not.toContain("Also marks the meeting action item");
  });

  it("ignores a blank linked-item title", () => {
    expect(linkedActionItemTitle({ linkedActionItem: { id: "act_1", title: "  " } })).toBeNull();
  });
});
