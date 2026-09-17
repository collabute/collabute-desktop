import { describe, expect, it } from "bun:test";
import {
  isTypesafeLiveCoachEnabled,
  shouldOfferCoachFromNoul,
  TYPESAFE_LIVE_COACH_THRESHOLD,
} from "./typesafe-coach";

describe("typesafe live coach trial", () => {
  it("stays off unless the flag and key are both set", () => {
    expect(isTypesafeLiveCoachEnabled({})).toBe(false);
    expect(
      isTypesafeLiveCoachEnabled({ TYPESAFE_LIVE_COACH: "1" })
    ).toBe(false);
    expect(
      isTypesafeLiveCoachEnabled({ TYPESAFE_API_KEY: "key" })
    ).toBe(false);
    expect(
      isTypesafeLiveCoachEnabled({
        TYPESAFE_LIVE_COACH: "1",
        TYPESAFE_API_KEY: "key",
      })
    ).toBe(true);
  });

  it("requires a strong yes before coaching", () => {
    expect(shouldOfferCoachFromNoul(0.5)).toBe(false);
    expect(shouldOfferCoachFromNoul(TYPESAFE_LIVE_COACH_THRESHOLD)).toBe(
      true
    );
  });
});
