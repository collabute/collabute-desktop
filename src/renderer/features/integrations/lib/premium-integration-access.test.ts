import { describe, expect, it } from "bun:test";
import { getPremiumIntegrationAccess } from "./premium-integration-access";

describe("getPremiumIntegrationAccess", () => {
  it("never exposes Connect while entitlement is unresolved", () => {
    expect(
      getPremiumIntegrationAccess({
        isLoading: true,
        isError: false,
        canUsePremiumIntegrations: undefined,
      })
    ).toBe("loading");
  });

  it("returns an upgrade state for Free workspaces", () => {
    expect(
      getPremiumIntegrationAccess({
        isLoading: false,
        isError: false,
        canUsePremiumIntegrations: false,
      })
    ).toBe("upgrade");
  });

  it("allows paid workspaces after entitlement resolves", () => {
    expect(
      getPremiumIntegrationAccess({
        isLoading: false,
        isError: false,
        canUsePremiumIntegrations: true,
      })
    ).toBe("allowed");
  });

  it("fails closed when entitlement cannot be loaded", () => {
    expect(
      getPremiumIntegrationAccess({
        isLoading: false,
        isError: true,
        canUsePremiumIntegrations: undefined,
      })
    ).toBe("unavailable");
  });
});
