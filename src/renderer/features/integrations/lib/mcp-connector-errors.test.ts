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

  it("falls back to the generic message for unknown or missing codes", () => {
    const generic = "Linear could not be connected. Please try again.";
    expect(describeMcpConnectorError("Linear", "oauth_failed")).toBe(generic);
    expect(describeMcpConnectorError("Linear", "something_new")).toBe(generic);
    expect(describeMcpConnectorError("Linear", null)).toBe(generic);
  });
});
