import type { IconSvgElement } from "@renderer/lib/hugeicons";
import {
  AiVoiceIcon,
  CreditCardIcon,
  CustomerSupportIcon,
  Notification01Icon,
  Plug01Icon,
  RoboticIcon,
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
  /** Only for people who belong to an organization (Team, Organization). */
  requiresOrg?: boolean;
}

export interface SettingsNavGroup {
  label: string;
  items: readonly SettingsNavItem[];
}

export const SETTINGS_NAV_GROUPS: readonly SettingsNavGroup[] = [
  {
    label: t("Voice and agents"),
    items: [
      {
        label: t("Voice"),
        headline: { title: t("Voice."), turn: t("Talk, don’t type.") },
        icon: AiVoiceIcon,
        tabs: [
          { id: "voice", label: t("Obvee") },
          { id: "dictation", label: t("Dictation") },
        ],
      },
      {
        label: t("Agents"),
        headline: { title: t("Agents."), turn: t("Hand off the work.") },
        icon: RoboticIcon,
        tabs: [
          { id: "agents", label: t("Coding") },
          { id: "browsers", label: t("Browsers") },
          { id: "ai-behavior", label: t("Assistant") },
        ],
      },
    ],
  },
  {
    label: t("Connections"),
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
        label: t("Notifications"),
        headline: { title: t("Notifications."), turn: t("Only what matters.") },
        icon: Notification01Icon,
        tabs: [{ id: "notifications", label: t("Notifications") }],
      },
    ],
  },
  {
    label: t("Account"),
    items: [
      {
        label: t("Profile"),
        headline: { title: t("Profile."), turn: t("Make it yours.") },
        icon: User02Icon,
        tabs: [{ id: "profile", label: t("Profile") }],
      },
      {
        label: t("Plan"),
        headline: { title: t("Plan."), turn: t("Pick what fits.") },
        icon: CreditCardIcon,
        tabs: [
          { id: "billing", label: t("Plan") },
          { id: "refer", label: t("Refer & earn") },
        ],
      },
      {
        label: t("Team"),
        headline: { title: t("Team."), turn: t("Who’s in the room.") },
        icon: UserGroupIcon,
        requiresOrg: true,
        tabs: [
          { id: "team", label: t("Members") },
          {
            id: "organization",
            label: t("Organization"),
            requiresOrgView: true,
          },
        ],
      },
    ],
  },
];

/**
 * The sidebar groups this person sees: Team and Organization only show for
 * someone in an organization. Groups left empty are dropped.
 */
export function visibleSettingsNavGroups(
  isOrgUser: boolean
): readonly SettingsNavGroup[] {
  if (isOrgUser) return SETTINGS_NAV_GROUPS;
  return SETTINGS_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.requiresOrg),
  })).filter((group) => group.items.length > 0);
}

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

/** True when the tab sits on a row only organization members see. */
export function settingsTabRequiresOrg(tab: SettingsTabId): boolean {
  return getSettingsNavItem(tab)?.requiresOrg === true;
}

export function getVisibleSettingsTabs(
  item: SettingsNavItem,
  { canViewOrg }: { canViewOrg: boolean }
): SettingsSubTab[] {
  return item.tabs.filter((tab) => !tab.requiresOrgView || canViewOrg);
}
