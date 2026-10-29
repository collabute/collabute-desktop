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
          "collabute://open?integration=mcp_linear&status=pending&claim=c1aim-Code_42-abcdef"
        )
      )
    ).toEqual({ provider: "linear", status: "pending", claim: "c1aim-Code_42-abcdef" });
  });

  it("turns a pending link without a well-formed claim into missing_claim", () => {
    for (const link of [
      "collabute://open?integration=mcp_linear&status=pending",
      "collabute://open?integration=mcp_linear&status=pending&claim=",
      "collabute://open?integration=mcp_linear&status=pending&claim=%20%20",
      // Too short, too long, or outside [A-Za-z0-9_-].
      "collabute://open?integration=mcp_linear&status=pending&claim=short-claim",
      `collabute://open?integration=mcp_linear&status=pending&claim=${"x".repeat(513)}`,
      "collabute://open?integration=mcp_linear&status=pending&claim=c1aim-Code_42%2Fslash",
      "collabute://open?integration=mcp_linear&status=pending&claim=%20c1aim-Code_42-padded",
    ]) {
      expect(parseMcpConnectorOAuthCompletion(new URL(link))).toEqual({
        provider: "linear",
        status: "error",
        errorCode: "missing_claim",
      });
    }
  });

  it("accepts claims from 16 to 512 URL-safe characters", () => {
    for (const claim of ["a".repeat(16), "A-z_0".repeat(100) + "ab"]) {
      expect(
        parseMcpConnectorOAuthCompletion(
          new URL(
            `collabute://open?integration=mcp_linear&status=pending&claim=${claim}`
          )
        )
      ).toEqual({ provider: "linear", status: "pending", claim });
    }
  });

  it("passes a bare success on (unverified) for the renderer to re-check", () => {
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
    expect(logged).toBe(
      "collabute://open?integration=mcp_linear&status=pending&claim=[redacted]"
    );
  });

  it("masks every param outside the allow-list", () => {
    const secrets = {
      exchange_code: "x-exch",
      pendingId: "x-pend",
      state: "x-state",
      claim: "x-claim",
      code: "x-code",
      token: "x-token",
      session_id: "x-sess",
      somethingNew: "x-new",
    };
    const query = new URLSearchParams({
      integration: "vercel",
      ...secrets,
    }).toString();
    const logged = redactDeepLinkForLog(
      `collabute://integrations/vercel/claim?${query}`
    );

    expect(logged.startsWith("collabute://integrations/vercel/claim?")).toBe(
      true
    );
    expect(logged).toContain("integration=vercel");
    for (const [name, value] of Object.entries(secrets)) {
      expect(logged).toContain(`${name}=[redacted]`);
      expect(logged).not.toContain(value);
    }
  });

  it("keeps the route and allow-listed params", () => {
    expect(
      redactDeepLinkForLog(
        "collabute://open?integration=mcp_linear&status=error&error=access_denied&provider=linear"
      )
    ).toBe(
      "collabute://open?integration=mcp_linear&status=error&error=access_denied&provider=linear"
    );
    expect(redactDeepLinkForLog("collabute://billing/success")).toBe(
      "collabute://billing/success"
    );
  });
});
