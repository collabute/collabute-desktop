import { describe, expect, it } from "bun:test";
import { describeMcpConnectorError } from "./mcp-connector-errors";

describe("describeMcpConnectorError", () => {
  it("explains a cancelled authorization", () => {
    expect(describeMcpConnectorError("Linear", "access_denied")).toBe(
      "Linear authorization was cancelled."
    );
  });

  it("asks to retry an expired sign-in", () => {
    expect(
      describeMcpConnectorError("Linear", "expired_or_invalid_state")
    ).toBe("The Linear sign-in expired or was interrupted. Please try again.");
  });

  it("explains claim failures", () => {
    expect(describeMcpConnectorError("Linear", "claim_signed_out")).toBe(
      "Sign in again, then connect Linear."
    );
    expect(describeMcpConnectorError("Linear", "claim_wrong_account")).toBe(
      "This Linear connection wasn't started from this account. Try connecting again."
    );
    const expired =
      "This Linear sign-in link expired or was already used. Try connecting again.";
    expect(describeMcpConnectorError("Linear", "claim_expired")).toBe(expired);
    expect(describeMcpConnectorError("Linear", "missing_claim")).toBe(expired);
    expect(describeMcpConnectorError("Linear", "claim_failed")).toBe(
      "Couldn't finish connecting Linear. Check your connection and try again."
    );
  });

  it("falls back to the generic message for unknown or missing codes", () => {
    const generic = "Linear could not be connected. Please try again.";
    expect(describeMcpConnectorError("Linear", "oauth_failed")).toBe(generic);
    expect(describeMcpConnectorError("Linear", "something_new")).toBe(generic);
    expect(describeMcpConnectorError("Linear", null)).toBe(generic);
  });
});
