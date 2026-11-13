import { describe, expect, it } from "bun:test";
import type { PersonalBillingEntitlement } from "@shared/types";
import { obveeAccessFrom } from "./obvee-setup-step";

function personal(
  tier: string,
  trialAvailable: boolean,
  status: string | null = null,
): PersonalBillingEntitlement {
  return {
    billingModel: "personal_v2",
    tier,
    status,
    gates: { canUseObvee: false },
    trial: {
      available: trialAvailable,
      active: false,
      eligibleTiers: ["lite", "pro", "ultra"],
    },
  } as unknown as PersonalBillingEntitlement;
}

describe("obveeAccessFrom", () => {
  it("leaves the step open when the plan can't be read or isn't personal", () => {
    expect(obveeAccessFrom(undefined)).toEqual({ unlock: null });
    expect(obveeAccessFrom(null)).toEqual({ unlock: null });
  });

  it("leaves the step open on Pro and Ultra, even out of minutes", () => {
    expect(obveeAccessFrom(personal("pro", false, "active"))).toEqual({
      unlock: null,
    });
    expect(obveeAccessFrom(personal("ultra", false, "active"))).toEqual({
      unlock: null,
    });
  });

  it("offers the Pro trial on Free while the trial is open", () => {
    expect(obveeAccessFrom(personal("free", true))).toEqual({
      unlock: "trial",
    });
  });

  it("offers Pro checkout on Free once the trial is used", () => {
    expect(obveeAccessFrom(personal("free", false))).toEqual({
      unlock: "subscribe",
    });
  });

  it("sends a Lite subscriber to change plan, not to a new checkout", () => {
    expect(obveeAccessFrom(personal("lite", false, "active"))).toEqual({
      unlock: "change",
    });
  });
});
