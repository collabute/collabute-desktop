import { describe, expect, it } from "bun:test";
import { getPublicUpdateError } from "./get-public-update-error";

describe("getPublicUpdateError", () => {
  it("redacts checksum details", () => {
    const error = new Error(
      "sha512 checksum mismatch, expected SECRET_HASH, got OTHER_HASH"
    );

    expect(getPublicUpdateError(error)).toEqual({
      code: "integrity",
      message: "The update could not be verified. Please try again later.",
    });
  });

  it("redacts URLs and credentials from unknown errors", () => {
    const publicError = getPublicUpdateError(
      new Error(
        "Request failed for https://updates.example.com/file?token=secret"
      )
    );

    expect(publicError).toEqual({
      code: "unknown",
      message: "Could not complete the update. Please try again later.",
    });
    expect(JSON.stringify(publicError)).not.toContain("secret");
  });

  it("returns actionable copy for network failures", () => {
    expect(getPublicUpdateError(new Error("connect ECONNRESET"))).toEqual({
      code: "network",
      message:
        "Could not connect to the update service. Check your connection and try again.",
    });
  });

  it("returns actionable copy for timeouts", () => {
    expect(getPublicUpdateError(new Error("Update check timed out"))).toEqual({
      code: "timeout",
      message:
        "The update check timed out. Check your connection and try again.",
    });
  });
});
