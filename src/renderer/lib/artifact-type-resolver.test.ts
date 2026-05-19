import { describe, expect, it } from "bun:test";
import { resolveArtifactTypeForResult } from "./artifact-type-resolver";

describe("resolveArtifactTypeForResult", () => {
  it("keeps task previews when prepare returns an executed task result", () => {
    expect(
      resolveArtifactTypeForResult("task_preview", {
        type: "task_executed",
      })
    ).toBe("task_preview");
  });

  it("keeps bulk task previews when prepare returns an executed bulk task result", () => {
    expect(
      resolveArtifactTypeForResult("bulk_task_preview", {
        type: "bulk_task_executed",
      })
    ).toBe("bulk_task_preview");
  });

  it("keeps normal preview artifact types unchanged", () => {
    expect(
      resolveArtifactTypeForResult("task_preview", {
        type: "task_preview",
      })
    ).toBe("task_preview");
  });

  it("uses renderable artifact types from unrelated results", () => {
    expect(
      resolveArtifactTypeForResult("meetings", {
        type: "connect_prompt",
      })
    ).toBe("connect_prompt");
  });

  it("ignores non-renderable result types", () => {
    expect(
      resolveArtifactTypeForResult("meetings", {
        type: "task_executed",
      })
    ).toBe("meetings");
  });
});
