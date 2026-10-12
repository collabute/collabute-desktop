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
import { t } from "@renderer/lib/i18n";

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
    label: t("Personal"),
    items: [
      {
        label: t("Profile"),
        headline: { title: t("Profile."), turn: t("Make it yours.") },
        icon: User02Icon,
        tabs: [{ id: "profile", label: t("Profile") }],
      },
      {
        label: t("Notifications"),
        headline: { title: t("Notifications."), turn: t("Only what matters.") },
        icon: Notification01Icon,
        tabs: [{ id: "notifications", label: t("Notifications") }],
      },
      {
        label: t("Dictation"),
        headline: { title: t("Dictation."), turn: t("Talk, don’t type.") },
        icon: Mic02Icon,
        tabs: [{ id: "dictation", label: t("Dictation") }],
      },
      {
        label: t("AI Behavior"),
        headline: {
          title: t("AI behavior."),
          turn: t("How Collabute works with you."),
        },
        icon: SparklesIcon,
        tabs: [
          { id: "ai-behavior", label: t("Assistant") },
          { id: "communication-agent", label: t("Sidekick") },
        ],
      },
    ],
  },
  {
    label: t("Workspace"),
    items: [
      {
        label: t("Connectors"),
        headline: {
          title: t("Connectors."),
          turn: t("Bring your tools along."),
        },
        icon: Plug01Icon,
        tabs: [
          { id: "integrations", label: t("Apps") },
          { id: "mcp", label: "MCP" },
        ],
      },
      {
        label: t("Team"),
        headline: { title: t("Team."), turn: t("Who’s in the room.") },
        icon: UserGroupIcon,
        tabs: [
          { id: "team", label: t("Members") },
          {
            id: "organization",
            label: t("Organization"),
            requiresOrgView: true,
          },
        ],
      },
      {
        label: t("Billing"),
        headline: { title: t("Billing."), turn: t("Plans and seats.") },
        icon: CreditCardIcon,
        tabs: [
          { id: "billing", label: t("Plan") },
          { id: "refer", label: t("Refer & earn") },
        ],
      },
    ],
  },
];

/** Pinned to the bottom of the settings sidebar, above the version line. */
export const SETTINGS_HELP_ITEM: SettingsNavItem = {
  label: t("Help"),
  headline: { title: t("Help."), turn: t("We’re listening.") },
  icon: CustomerSupportIcon,
  tabs: [
    { id: "support", label: t("New request") },
    { id: "support-requests", label: t("My requests") },
  ],
};

/** Opened from the version line, not from a sidebar row. */
export const SETTINGS_ABOUT_TAB: SettingsTabId = "about";

export const SETTINGS_ABOUT_HEADLINE: SettingsHeadlineCopy = {
  title: "Collabute.",
  turn: t("What’s running."),
};

const ALL_NAV_ITEMS: readonly SettingsNavItem[] = [
  ...SETTINGS_NAV_GROUPS.flatMap((group) => group.items),
  SETTINGS_HELP_ITEM,
];

export function getSettingsNavItem(
  tab: SettingsTabId
): SettingsNavItem | undefined {
  return ALL_NAV_ITEMS.find((item) =>
    item.tabs.some((entry) => entry.id === tab)
  );
}

export function getVisibleSettingsTabs(
  item: SettingsNavItem,
  { canViewOrg }: { canViewOrg: boolean }
): SettingsSubTab[] {
  return item.tabs.filter((tab) => !tab.requiresOrgView || canViewOrg);
}
