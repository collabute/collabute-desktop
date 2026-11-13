import { describe, expect, it } from "bun:test";
import type { PersonalBillingEntitlement } from "@shared/types";
import { obveeAccessFrom } from "./obvee-setup-step";

function personal(
  canUseObvee: boolean,
  trial: { available: boolean; eligibleTiers: string[] },
): PersonalBillingEntitlement {
  return {
    gates: { canUseObvee },
    trial,
  } as unknown as PersonalBillingEntitlement;
}

describe("obveeAccessFrom", () => {
  it("leaves the step open when the plan can't be read or isn't personal", () => {
    expect(obveeAccessFrom(undefined)).toEqual({ locked: false, trial: false });
    expect(obveeAccessFrom(null)).toEqual({ locked: false, trial: false });
  });

  it("leaves the step open on a plan with Obvee", () => {
    expect(
      obveeAccessFrom(
        personal(true, { available: true, eligibleTiers: ["pro"] }),
      ),
    ).toEqual({ locked: false, trial: false });
  });

  it("offers the Pro trial when Obvee is locked and the trial is open", () => {
    expect(
      obveeAccessFrom(
        personal(false, { available: true, eligibleTiers: ["lite", "pro"] }),
      ),
    ).toEqual({ locked: true, trial: true });
  });

  it("offers Pro without a trial once the trial is used", () => {
    expect(
      obveeAccessFrom(
        personal(false, { available: false, eligibleTiers: ["pro"] }),
      ),
    ).toEqual({ locked: true, trial: false });
  });
});
