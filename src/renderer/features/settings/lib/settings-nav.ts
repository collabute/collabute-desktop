import type { IconSvgElement } from "@renderer/lib/hugeicons";
import {
  CreditCardIcon,
  CustomerSupportIcon,
  Mic02Icon,
  Notification01Icon,
  Plug01Icon,
  SparklesIcon,
  User02Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import type { SettingsTabId } from "@shared/types";

export interface SettingsSubTab {
  id: SettingsTabId;
  label: string;
  /** Hidden unless the user holds `OrgPermission.ORG_VIEW`. */
  requiresOrgView?: boolean;
}

/**
 * One sidebar row. Rows with several `tabs` render as a single page with a
 * tab bar; every tab keeps its own `SettingsTabId` so tray and in-app deep
 * links (e.g. "mcp", "support-requests") still land on the right view.
 */
export interface SettingsHeadlineCopy {
  /** "Profile." */
  title: string;
  /** The italic second line: "Make it yours." */
  turn: string;
}

export interface SettingsNavItem {
  label: string;
  icon: IconSvgElement;
  headline: SettingsHeadlineCopy;
  /** The first tab is the one the sidebar row opens. */
  tabs: readonly [SettingsSubTab, ...SettingsSubTab[]];
}

export interface SettingsNavGroup {
  label: string;
  items: readonly SettingsNavItem[];
}

export const SETTINGS_NAV_GROUPS: readonly SettingsNavGroup[] = [
  {
    label: "Personal",
    items: [
      {
        label: "Profile",
        headline: { title: "Profile.", turn: "Make it yours." },
        icon: User02Icon,
        tabs: [{ id: "profile", label: "Profile" }],
      },
      {
        label: "Notifications",
        headline: { title: "Notifications.", turn: "Only what matters." },
        icon: Notification01Icon,
        tabs: [{ id: "notifications", label: "Notifications" }],
      },
      {
        label: "Dictation",
        headline: { title: "Dictation.", turn: "Talk, don’t type." },
        icon: Mic02Icon,
        tabs: [{ id: "dictation", label: "Dictation" }],
      },
      {
        label: "AI Behavior",
        headline: { title: "AI behavior.", turn: "How Collabute works with you." },
        icon: SparklesIcon,
        tabs: [
          { id: "ai-behavior", label: "Assistant" },
          { id: "communication-agent", label: "Sidekick" },
        ],
      },
    ],
  },
  {
    label: "Workspace",
    items: [
      {
        label: "Connectors",
        headline: { title: "Connectors.", turn: "Bring your tools along." },
        icon: Plug01Icon,
        tabs: [
          { id: "integrations", label: "Apps" },
          { id: "mcp", label: "MCP" },
        ],
      },
      {
        label: "Team",
        headline: { title: "Team.", turn: "Who’s in the room." },
        icon: UserGroupIcon,
        tabs: [
          { id: "team", label: "Members" },
          { id: "organization", label: "Organization", requiresOrgView: true },
        ],
      },
      {
        label: "Billing",
        headline: { title: "Billing.", turn: "Plans and seats." },
        icon: CreditCardIcon,
        tabs: [
          { id: "billing", label: "Plan" },
          { id: "refer", label: "Refer & earn" },
        ],
      },
    ],
  },
];

/** Pinned to the bottom of the settings sidebar, above the version line. */
export const SETTINGS_HELP_ITEM: SettingsNavItem = {
  label: "Help",
  headline: { title: "Help.", turn: "We’re listening." },
  icon: CustomerSupportIcon,
  tabs: [
    { id: "support", label: "New request" },
    { id: "support-requests", label: "My requests" },
  ],
};

/** Opened from the version line, not from a sidebar row. */
export const SETTINGS_ABOUT_TAB: SettingsTabId = "about";

export const SETTINGS_ABOUT_HEADLINE: SettingsHeadlineCopy = {
  title: "Collabute.",
  turn: "What’s running.",
};

const ALL_NAV_ITEMS: readonly SettingsNavItem[] = [
  ...SETTINGS_NAV_GROUPS.flatMap((group) => group.items),
  SETTINGS_HELP_ITEM,
];

export function getSettingsNavItem(
  tab: SettingsTabId
): SettingsNavItem | undefined {
  return ALL_NAV_ITEMS.find((item) => item.tabs.some((t) => t.id === tab));
}

export function getVisibleSettingsTabs(
  item: SettingsNavItem,
  { canViewOrg }: { canViewOrg: boolean }
): SettingsSubTab[] {
  return item.tabs.filter((tab) => !tab.requiresOrgView || canViewOrg);
}
