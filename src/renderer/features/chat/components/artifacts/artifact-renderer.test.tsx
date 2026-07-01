import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { Artifact } from "@renderer/features/chat/components/types";
import { ArtifactRenderer } from "./artifact-renderer";

describe("ArtifactRenderer task execution results", () => {
  it("renders auto-executed task success under the retained preview type", () => {
    const artifact: Artifact = {
      id: "tool-1",
      type: "task_preview",
      status: "complete",
      toolName: "prepareCreateTask",
      defaultExpanded: true,
      data: {
        type: "task_executed",
        action: "create",
        requiresConfirmation: false,
        task: {
          key: "COL-537",
          title: "Trust bank model",
        },
      },
    };

    const html = renderToStaticMarkup(<ArtifactRenderer artifact={artifact} />);

    expect(html).toContain("Completed automatically based on your trust setting.");
    expect(html).toContain("Trust bank model");
  });

  it("renders auto-executed task errors instead of returning null", () => {
    const artifact: Artifact = {
      id: "tool-1",
      type: "task_preview",
      status: "complete",
      toolName: "prepareCreateTask",
      defaultExpanded: true,
      data: {
        type: "task_executed",
        action: "create",
        requiresConfirmation: false,
        error: "Default team missing",
        code: "default_team_missing",
      },
    };

    const html = renderToStaticMarkup(<ArtifactRenderer artifact={artifact} />);

    expect(html).toContain("Set a default Linear team");
    expect(html).toContain("Default team missing");
  });
});
