import { describe, expect, it } from "bun:test";
import type { AuthUser } from "../../shared/types";
import { applyOrganizationOnboardingResult } from "../../shared/lib/onboarding";

describe("renderer onboarding gate transition", () => {
  it("does not fall through to personal onboarding after full onboarding succeeds", () => {
    const user: AuthUser = {
      id: "user_1",
      email: "beh@example.com",
      name: null,
      organizationId: null,
      organizationName: null,
      needsOnboarding: true,
      needsPersonalOnboarding: true,
    };

    const nextUser = applyOrganizationOnboardingResult(user, {
      success: true,
      user: {
        id: "user_1",
        email: "beh@example.com",
        name: "Beh Evans",
      },
      organization: {
        id: "org_1",
        name: "Zahal Val Merikh",
        slug: "zahal-val-merikh",
      },
    });

    expect(nextUser.needsOnboarding).toBe(false);
    expect(nextUser.needsPersonalOnboarding).toBe(false);
    expect(nextUser.organizationId).toBe("org_1");
  });
});
