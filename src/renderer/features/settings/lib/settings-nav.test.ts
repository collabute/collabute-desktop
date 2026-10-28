import { describe, expect, it } from "bun:test";
import type { SettingsTabId } from "@shared/types";
import {
  getSettingsNavItem,
  SETTINGS_NAV_GROUPS,
  settingsTabRequiresOrg,
  visibleSettingsNavGroups,
} from "./settings-nav";

const tabIds = (groups: typeof SETTINGS_NAV_GROUPS) =>
  groups.flatMap((group) =>
    group.items.flatMap((item) => item.tabs.map((tab) => tab.id))
  );

describe("settings nav", () => {
  it("keeps every deep-linked tab reachable from a row", () => {
    const ids: SettingsTabId[] = [
      "voice",
      "dictation",
      "agents",
      "browsers",
      "ai-behavior",
      "integrations",
      "mcp",
      "notifications",
      "profile",
      "billing",
      "refer",
      "team",
      "organization",
      "support",
      "support-requests",
    ];
    for (const id of ids) expect(getSettingsNavItem(id)).toBeDefined();
  });

  it("opens AI behavior under Agents", () => {
    expect(getSettingsNavItem("ai-behavior")).toBe(
      getSettingsNavItem("agents")
    );
  });

  it("shows Team and Organization only to organization members", () => {
    expect(visibleSettingsNavGroups(true)).toBe(SETTINGS_NAV_GROUPS);
    const personal = tabIds(visibleSettingsNavGroups(false));
    expect(personal).not.toContain("team");
    expect(personal).not.toContain("organization");
    expect(personal).toContain("profile");
    expect(personal).toContain("billing");
    expect(settingsTabRequiresOrg("organization")).toBe(true);
    expect(settingsTabRequiresOrg("profile")).toBe(false);
    for (const group of visibleSettingsNavGroups(false)) {
      expect(group.items.length).toBeGreaterThan(0);
    }
  });
});
