import type { AuthUser } from "../types";

export interface OnboardingCompleteResult {
  success: boolean;
  user?: { id: string; name: string; email: string };
  organization?: { id: string; name: string; slug: string };
  error?: string;
}

export interface PersonalOnboardingCompleteResult {
  success: boolean;
  error?: string;
}

export type OnboardingCompletionResult =
  | OnboardingCompleteResult
  | PersonalOnboardingCompleteResult;

export function applyOrganizationOnboardingResult(
  currentUser: AuthUser,
  result: OnboardingCompletionResult
): AuthUser {
  const user = "user" in result ? result.user : undefined;
  const organization =
    "organization" in result ? result.organization : undefined;

  return {
    ...currentUser,
    id: user?.id ?? currentUser.id,
    email: user?.email ?? currentUser.email,
    name: user?.name ?? currentUser.name,
    organizationId: organization?.id ?? currentUser.organizationId,
    organizationName: organization?.name ?? currentUser.organizationName,
    needsOnboarding: false,
    needsPersonalOnboarding: false,
  };
}

export function applyPersonalOnboardingResult(
  currentUser: AuthUser,
  name: string
): AuthUser {
  return {
    ...currentUser,
    name,
    needsPersonalOnboarding: false,
  };
}
