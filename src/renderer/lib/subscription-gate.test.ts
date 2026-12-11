import { describe, expect, it } from "bun:test";
import {
  detectSubscriptionGateFromMessage,
  getSubscriptionGateFromCode,
  getSubscriptionGateFromError,
} from "./subscription-gate";

// The gateway emits a fixed set of subscription-gate messages from
// gateway.controller.ts (collabute-gateway). These tests pin the message
// contract; if gateway copy changes, update both sides together.
describe("detectSubscriptionGateFromMessage", () => {
  it("detects the premium-integration paid plan gate", () => {
    expect(
      detectSubscriptionGateFromMessage(
        "This feature requires a paid plan. Upgrade to Pro to continue."
      )
    ).toEqual({
      reason: "PREMIUM_FEATURE_REQUIRES_PAID_PLAN",
      requiredTier: "teams",
      variant: "upgrade",
    });
  });

  it("detects past-due gates", () => {
    expect(
      detectSubscriptionGateFromMessage(
        "Your workspace billing is past due. Update payment to keep using premium integrations."
      )
    ).toEqual({ reason: "PAST_DUE", requiredTier: "teams", variant: "past_due" });

    expect(
      detectSubscriptionGateFromMessage(
        "Recording is locked until your billing payment is updated."
      )
    ).toEqual({ reason: "PAST_DUE", requiredTier: "teams", variant: "past_due" });
  });

  it("detects tier-specific recording and AI locks", () => {
    expect(
      detectSubscriptionGateFromMessage(
        "Recording is locked until your workspace upgrades to Business."
      )
    ).toEqual({
      reason: "BUSINESSES_PLAN_REQUIRED",
      requiredTier: "businesses",
      variant: "upgrade",
    });

    expect(
      detectSubscriptionGateFromMessage(
        "AI actions are locked until your workspace upgrades to Pro."
      )
    ).toEqual({
      reason: "TEAMS_PLAN_REQUIRED",
      requiredTier: "teams",
      variant: "upgrade",
    });
  });

  it("detects free-quota locks", () => {
    expect(
      detectSubscriptionGateFromMessage(
        "AI actions are locked until your workspace upgrades from Free."
      )
    ).toEqual({
      reason: "FREE_QUOTA_EXCEEDED",
      requiredTier: "teams",
      variant: "upgrade",
    });
  });

  it("returns null for unrelated errors", () => {
    expect(detectSubscriptionGateFromMessage("Linear team not found")).toBeNull();
    expect(detectSubscriptionGateFromMessage("Failed to connect Vercel")).toBeNull();
    expect(detectSubscriptionGateFromMessage("")).toBeNull();
  });
});

describe("getSubscriptionGateFromError", () => {
  it("detects gates through Electron's IPC error wrapping", () => {
    const err = new Error(
      "Error invoking remote method 'slack:connect': Error: This feature requires a paid plan. Upgrade to Pro to continue."
    );

    expect(getSubscriptionGateFromError(err)?.reason).toBe(
      "PREMIUM_FEATURE_REQUIRES_PAID_PLAN"
    );
  });

  it("returns null for non-Error values and unrelated errors", () => {
    expect(getSubscriptionGateFromError(null)).toBeNull();
    expect(getSubscriptionGateFromError("nope")).toBeNull();
    expect(getSubscriptionGateFromError(new Error("Network down"))).toBeNull();
  });
});

describe("getSubscriptionGateFromCode", () => {
  it("maps structured gate codes, normalizing legacy aliases", () => {
    expect(getSubscriptionGateFromCode("TEAMS_PLAN_REQUIRED")).toEqual({
      reason: "TEAMS_PLAN_REQUIRED",
      requiredTier: "teams",
      variant: "upgrade",
    });
    expect(getSubscriptionGateFromCode("BIG_TEAMS_PLAN_REQUIRED")).toEqual({
      reason: "BUSINESSES_PLAN_REQUIRED",
      requiredTier: "businesses",
      variant: "upgrade",
    });
    expect(getSubscriptionGateFromCode("PAST_DUE")?.variant).toBe("past_due");
    expect(
      getSubscriptionGateFromCode("TEAM_SIZE_REQUIRES_SUBSCRIPTION", "businesses")
        ?.requiredTier
    ).toBe("businesses");
  });

  it("returns null for non-gate codes", () => {
    expect(getSubscriptionGateFromCode("NOT_AUTHENTICATED")).toBeNull();
    expect(getSubscriptionGateFromCode(undefined)).toBeNull();
  });
});

describe("personal_v2 gate codes", () => {
  it("routes forwarded codes before matching any message", () => {
    const error = new Error(
      `Error invoking remote method 'billing:create-checkout': Error: Something else entirely [[collabute-error:${JSON.stringify(
        {
          code: "OBVEE_MINUTES_EXHAUSTED",
          status: 402,
          obvee: { includedLeftSeconds: 0, creditSeconds: 0 },
        }
      )}]]`
    );

    expect(getSubscriptionGateFromError(error)).toEqual({
      reason: "OBVEE_MINUTES_EXHAUSTED",
      requiredTier: "teams",
      variant: "upgrade",
      obvee: { includedLeftSeconds: 0, creditSeconds: 0 },
    });
  });

  it("keeps the personal plan the gateway named and maps legacy Lite to Pro", () => {
    expect(getSubscriptionGateFromCode("PLAN_REQUIRED_PRO", "pro")).toEqual({
      reason: "PLAN_REQUIRED_PRO",
      requiredTier: "teams",
      variant: "upgrade",
      requiredPersonalTier: "pro",
    });
    expect(
      getSubscriptionGateFromCode("PLAN_REQUIRED_LITE")?.requiredPersonalTier
    ).toBe("pro");
    expect(
      getSubscriptionGateFromCode("PLAN_REQUIRED_LITE", "lite")
        ?.requiredPersonalTier
    ).toBe("pro");
    expect(getSubscriptionGateFromCode("MEETING_LIMIT_REACHED")?.variant).toBe(
      "upgrade"
    );
  });

  it("falls back to the message when the code is unknown", () => {
    const error = new Error(
      `Upgrade to Pro to continue. [[collabute-error:${JSON.stringify({
        code: "SOMETHING_NEW",
      })}]]`
    );
    expect(getSubscriptionGateFromError(error)?.reason).toBe(
      "TEAMS_PLAN_REQUIRED"
    );
  });
});
