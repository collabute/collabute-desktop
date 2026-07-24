import { describe, expect, it } from "bun:test";
import { parseIntegrationOAuthCompletion } from "./integration-oauth-completion";

describe("parseIntegrationOAuthCompletion", () => {
  it("turns a Linear ownership conflict into actionable desktop copy", () => {
    const result = parseIntegrationOAuthCompletion(
      new URL(
        "collabute://open?integration=linear&status=error&error=workspace_already_connected"
      )
    );

    expect(result).toEqual({
      provider: "linear",
      success: false,
      error:
        "This Linear workspace is already connected to another Collabute workspace. Disconnect it there, then try again.",
    });
  });

  it("recognizes a successful Slack completion", () => {
    expect(
      parseIntegrationOAuthCompletion(
        new URL("collabute://open?integration=slack&status=connected")
      )
    ).toEqual({
      provider: "slack",
      success: true,
      error: undefined,
    });
  });

  it("ignores unrelated deep links", () => {
    expect(
      parseIntegrationOAuthCompletion(
        new URL("collabute://open?integration=notion&status=success")
      )
    ).toBeNull();
  });
});
