import { describe, expect, it } from "bun:test";
import type { IntegrationSettings } from "@shared/types";
import {
  canUseCodingAgentSetting,
  normalizeAccessRole,
} from "./use-coding-agent-access";

function settings(
  overrides: Partial<IntegrationSettings> = {}
): IntegrationSettings {
  return {
    id: "set_1",
    organizationId: "org_1",
    integrationType: "cursor",
    enabled: true,
    allowedRoles: ["admin", "owner"],
    config: {},
    installedBy: null,
    installedAt: null,
    createdAt: "",
    updatedAt: "",
    ...overrides,
  };
}

describe("coding agent access", () => {
  it("inherits admin/owner only when the settings row is missing", () => {
    expect(canUseCodingAgentSetting(undefined, "admin")).toBe(true);
    expect(canUseCodingAgentSetting(undefined, "Admin")).toBe(true);
    expect(canUseCodingAgentSetting(undefined, "owner")).toBe(true);
    expect(canUseCodingAgentSetting(undefined, "member")).toBe(false);
    expect(canUseCodingAgentSetting(undefined, "pm")).toBe(false);
  });

  it("matches allowedRoles case-insensitively", () => {
    expect(normalizeAccessRole("Admin")).toBe("admin");
    expect(
      canUseCodingAgentSetting(settings({ allowedRoles: ["Admin"] }), "admin")
    ).toBe(true);
    expect(
      canUseCodingAgentSetting(settings({ allowedRoles: ["admin"] }), "Admin")
    ).toBe(true);
    expect(
      canUseCodingAgentSetting(settings({ allowedRoles: ["admin"] }), "member")
    ).toBe(false);
  });

  it("denies a disabled row even for admins", () => {
    expect(
      canUseCodingAgentSetting(settings({ enabled: false }), "admin")
    ).toBe(false);
  });
});
