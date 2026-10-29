import { describe, expect, it } from "bun:test";
import {
  parseIntegrationOAuthCompletion,
  parseMcpConnectorOAuthCompletion,
  redactDeepLinkForLog,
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
  it("returns the provider and claim code of a pending completion", () => {
    expect(
      parseMcpConnectorOAuthCompletion(
        new URL(
          "collabute://open?integration=mcp_linear&status=pending&claim=c1aim-Code_42"
        )
      )
    ).toEqual({ provider: "linear", status: "pending", claim: "c1aim-Code_42" });
  });

  it("turns a pending link without a usable claim into missing_claim", () => {
    for (const link of [
      "collabute://open?integration=mcp_linear&status=pending",
      "collabute://open?integration=mcp_linear&status=pending&claim=",
      "collabute://open?integration=mcp_linear&status=pending&claim=%20%20",
      `collabute://open?integration=mcp_linear&status=pending&claim=${"x".repeat(513)}`,
    ]) {
      expect(parseMcpConnectorOAuthCompletion(new URL(link))).toEqual({
        provider: "linear",
        status: "error",
        errorCode: "missing_claim",
      });
    }
  });

  it("still reads a successful connector completion", () => {
    expect(
      parseMcpConnectorOAuthCompletion(
        new URL("collabute://open?integration=mcp_linear&status=success")
      )
    ).toEqual({ provider: "linear", status: "success" });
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
      status: "error",
      errorCode: "oauth_exchange_failed",
    });
  });

  it("falls back to oauth_failed for a missing or odd error code", () => {
    expect(
      parseMcpConnectorOAuthCompletion(
        new URL("collabute://open?integration=mcp_slack&status=error")
      )
    ).toEqual({ provider: "slack", status: "error", errorCode: "oauth_failed" });
    expect(
      parseMcpConnectorOAuthCompletion(
        new URL(
          "collabute://open?integration=mcp_linear&status=error&error=%3Cscript%3E"
        )
      )
    ).toEqual({ provider: "linear", status: "error", errorCode: "oauth_failed" });
  });

  it("treats any other status as a failure", () => {
    expect(
      parseMcpConnectorOAuthCompletion(
        new URL("collabute://open?integration=mcp_linear&status=connected")
      )?.status
    ).toBe("error");
  });

  it("ignores other integrations and malformed provider ids", () => {
    for (const link of [
      "collabute://open?integration=linear&status=success",
      "collabute://open?integration=slack&status=success",
      "collabute://open?integration=mcp_&status=success",
      "collabute://open?integration=mcp_Linear&status=success",
      "collabute://open?integration=mcp_..%2Fx&status=success",
      "collabute://open?integration=mcp_Linear&status=pending&claim=abc",
      "collabute://open",
    ]) {
      expect(parseMcpConnectorOAuthCompletion(new URL(link))).toBeNull();
    }
  });
});

describe("redactDeepLinkForLog", () => {
  it("masks the claim code", () => {
    const logged = redactDeepLinkForLog(
      "collabute://open?integration=mcp_linear&status=pending&claim=s3cret-claim"
    );
    expect(logged).not.toContain("s3cret-claim");
    expect(logged).toContain("integration=mcp_linear");
    expect(logged).toContain("claim=%5Bredacted%5D");
  });

  it("leaves links without secrets alone", () => {
    const link = "collabute://open?integration=mcp_linear&status=success";
    expect(redactDeepLinkForLog(link)).toBe(link);
  });
});
