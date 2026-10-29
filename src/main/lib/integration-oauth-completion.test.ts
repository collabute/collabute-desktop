import { describe, expect, it } from "bun:test";
import {
  parseIntegrationOAuthCompletion,
  parseMcpConnectorOAuthCompletion,
} from "./integration-oauth-completion";

describe("parseIntegrationOAuthCompletion", () => {
  it("turns a Slack ownership conflict into actionable desktop copy", () => {
    const result = parseIntegrationOAuthCompletion(
      new URL(
        "collabute://open?integration=slack&status=error&error=workspace_already_connected"
      )
    );

    expect(result).toEqual({
      provider: "slack",
      success: false,
      error:
        "This Slack workspace is already connected to another Collabute workspace. Disconnect it there, then try again.",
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
    expect(
      parseIntegrationOAuthCompletion(
        new URL("collabute://open?integration=mcp_linear&status=success")
      )
    ).toBeNull();
  });
});

describe("parseMcpConnectorOAuthCompletion", () => {
  it("reads a successful connector completion", () => {
    expect(
      parseMcpConnectorOAuthCompletion(
        new URL("collabute://open?integration=mcp_linear&status=success")
      )
    ).toEqual({ provider: "linear", success: true, errorCode: null });
  });

  it("keeps the gateway's error code on failure", () => {
    expect(
      parseMcpConnectorOAuthCompletion(
        new URL(
          "collabute://open?integration=mcp_linear&status=error&error=oauth_exchange_failed"
        )
      )
    ).toEqual({
      provider: "linear",
      success: false,
      errorCode: "oauth_exchange_failed",
    });
  });

  it("falls back to oauth_failed for a missing or odd error code", () => {
    expect(
      parseMcpConnectorOAuthCompletion(
        new URL("collabute://open?integration=mcp_slack&status=error")
      )
    ).toEqual({ provider: "slack", success: false, errorCode: "oauth_failed" });
    expect(
      parseMcpConnectorOAuthCompletion(
        new URL(
          "collabute://open?integration=mcp_linear&status=error&error=%3Cscript%3E"
        )
      )?.errorCode
    ).toBe("oauth_failed");
  });

  it("treats any status other than success as a failure", () => {
    expect(
      parseMcpConnectorOAuthCompletion(
        new URL("collabute://open?integration=mcp_linear&status=connected")
      )?.success
    ).toBe(false);
  });

  it("ignores other integrations and malformed provider ids", () => {
    for (const link of [
      "collabute://open?integration=linear&status=success",
      "collabute://open?integration=slack&status=success",
      "collabute://open?integration=mcp_&status=success",
      "collabute://open?integration=mcp_Linear&status=success",
      "collabute://open?integration=mcp_..%2Fx&status=success",
      "collabute://open",
    ]) {
      expect(parseMcpConnectorOAuthCompletion(new URL(link))).toBeNull();
    }
  });
});
