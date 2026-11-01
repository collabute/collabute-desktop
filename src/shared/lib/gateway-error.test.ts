import { describe, expect, it } from "bun:test";
import {
  decodeGatewayErrorMessage,
  encodeGatewayErrorMessage,
  GatewayRequestError,
  getAttachedGatewayErrorInfo,
  readGatewayErrorInfo,
  readGatewayErrorMessage,
} from "./gateway-error";

describe("readGatewayErrorInfo", () => {
  it("reads the personal_v2 error body", () => {
    expect(
      readGatewayErrorInfo(
        {
          code: "OBVEE_MINUTES_EXHAUSTED",
          message: "You're out of Obvee minutes.",
          obvee: { includedLeftSeconds: 0, creditSeconds: 90.7 },
        },
        402
      )
    ).toEqual({
      code: "OBVEE_MINUTES_EXHAUSTED",
      status: 402,
      obvee: { includedLeftSeconds: 0, creditSeconds: 90 },
    });
  });

  it("reads requiredTier from flat and nested shapes", () => {
    expect(
      readGatewayErrorInfo({ code: "PLAN_REQUIRED_PRO", requiredTier: "pro" })
    ).toEqual({ code: "PLAN_REQUIRED_PRO", requiredTier: "pro" });
    expect(
      readGatewayErrorInfo({
        error: {
          code: "TEAMS_PLAN_REQUIRED",
          details: { requiredTier: "teams" },
        },
      })
    ).toEqual({ code: "TEAMS_PLAN_REQUIRED", requiredTier: "teams" });
  });

  it("returns null without a code", () => {
    expect(readGatewayErrorInfo({ message: "nope" })).toBeNull();
    expect(readGatewayErrorInfo(null)).toBeNull();
    expect(readGatewayErrorInfo("PLAN_REQUIRED_PRO")).toBeNull();
  });
});

describe("readGatewayErrorMessage", () => {
  it("prefers the flat message, then the nested one", () => {
    expect(readGatewayErrorMessage({ message: " Hi " })).toBe("Hi");
    expect(readGatewayErrorMessage({ error: { message: "Nested" } })).toBe(
      "Nested"
    );
    expect(readGatewayErrorMessage({})).toBeNull();
  });
});

describe("encode / decode", () => {
  it("round-trips the details through an Error message", () => {
    const info = {
      code: "PLAN_REQUIRED_PRO",
      status: 403,
      requiredTier: "pro",
    };
    const encoded = encodeGatewayErrorMessage("Obvee is on Pro.", info);
    expect(decodeGatewayErrorMessage(encoded)).toEqual({
      message: "Obvee is on Pro.",
      info,
    });
  });

  it("leaves plain messages alone", () => {
    expect(decodeGatewayErrorMessage("Linear team not found")).toEqual({
      message: "Linear team not found",
      info: null,
    });
  });

  it("does not tag a message twice", () => {
    const once = encodeGatewayErrorMessage("x", { code: "A" });
    expect(encodeGatewayErrorMessage(once, { code: "B" })).toBe(once);
  });

  it("survives a broken tag", () => {
    expect(
      decodeGatewayErrorMessage("Oops [[collabute-error:{not json}]]")
    ).toEqual({ message: "Oops", info: null });
  });
});

describe("getAttachedGatewayErrorInfo", () => {
  it("reads GatewayRequestError and errors with a gateway field", () => {
    const info = { code: "MEETING_LIMIT_REACHED", status: 402 };
    expect(
      getAttachedGatewayErrorInfo(new GatewayRequestError("limit", info))
    ).toEqual(info);
    expect(
      getAttachedGatewayErrorInfo(
        Object.assign(new Error("x"), { gateway: info })
      )
    ).toEqual(info);
    expect(getAttachedGatewayErrorInfo(new Error("x"))).toBeNull();
  });
});
