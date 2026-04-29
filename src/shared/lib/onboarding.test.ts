import { describe, expect, it } from "bun:test";
import type { AuthUser } from "../types";
import {
  applyOrganizationOnboardingResult,
  applyPersonalOnboardingResult,
} from "./onboarding";

const baseUser: AuthUser = {
  id: "user_1",
  email: "old@example.com",
  name: null,
  organizationId: null,
  organizationName: null,
  needsOnboarding: true,
  needsPersonalOnboarding: true,
};

describe("onboarding auth user state", () => {
  it("stores returned organization data and clears both full onboarding gates", () => {
    const nextUser = applyOrganizationOnboardingResult(baseUser, {
      success: true,
      user: {
        id: "user_2",
        email: "new@example.com",
        name: "Beh Evans",
      },
      organization: {
        id: "org_1",
        name: "Zahal Val Merikh",
        slug: "zahal-val-merikh",
      },
    });

    expect(nextUser).toEqual({
      ...baseUser,
      id: "user_2",
      email: "new@example.com",
      name: "Beh Evans",
      organizationId: "org_1",
      organizationName: "Zahal Val Merikh",
      needsOnboarding: false,
      needsPersonalOnboarding: false,
    });
  });

  it("keeps personal onboarding scoped to the personal gate", () => {
    const nextUser = applyPersonalOnboardingResult(baseUser, "Beh Evans");

    expect(nextUser).toEqual({
      ...baseUser,
      name: "Beh Evans",
      needsOnboarding: true,
      needsPersonalOnboarding: false,
    });
  });
});
