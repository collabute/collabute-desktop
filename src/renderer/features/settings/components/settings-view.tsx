import { useEffect } from "react";
import type { AuthUser, SettingsTabId } from "@shared/types";
import { OrgPermission } from "@shared/types";
import { ProfileSettings } from "./profile-settings";
import { DictationSettings } from "./dictation-settings";
import { VoiceSettings } from "./voice-settings";
import { AgentsBrowserSettings, AgentsCodingSettings } from "./agents-settings";
import { AiBehaviorSettings } from "./ai-behavior-settings";
import { NotificationsSettings } from "./notifications-settings";
import { IntegrationsSettings } from "./integrations-settings";
import { TeamSettings } from "./team-settings";
import { OrganizationSettings } from "./organization-settings";
import { AboutSettings } from "./about-settings";
import { SupportSettings } from "./support-settings";
import { SupportRequestsSettings } from "./support-requests-settings";
import { ReferSettings } from "./refer-settings";
import { BillingSettings } from "./billing-settings";
import { McpSettings } from "./mcp-settings";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import {
  SETTINGS_EVENTS,
  REFERRAL_EVENTS,
} from "@renderer/lib/analytics/events";
import { useMyPermissions } from "@renderer/features/settings/hooks/use-org-settings";
import { Tabs } from "@renderer/components/ui/tabs";
import {
  getSettingsNavItem,
  getVisibleSettingsTabs,
  settingsTabRequiresOrg,
  SETTINGS_ABOUT_HEADLINE,
} from "@renderer/features/settings/lib/settings-nav";
import { SettingsHeadline } from "./settings-ui";

type TabId = SettingsTabId;

interface SettingsViewProps {
  user: AuthUser | null;
  initialTab?: TabId;
  onTabChange?: (tab: TabId) => void;
}

export function SettingsView({
  user,
  initialTab = "profile",
  onTabChange,
}: SettingsViewProps) {
  const { data: permissions } = useMyPermissions();
  const canViewOrg =
    permissions?.permissions?.includes(OrgPermission.ORG_VIEW) ?? false;
  const isOrgUser = Boolean(
    user?.organizationId || permissions?.organizationId
  );
  // Stale deep links: Team and Organization are for organization members.
  const activeTab: TabId =
    settingsTabRequiresOrg(initialTab) && !isOrgUser
      ? "profile"
      : initialTab === "organization" && !canViewOrg
        ? "team"
        : initialTab === "communication-agent"
          ? "ai-behavior"
          : initialTab;
  const navItem = getSettingsNavItem(activeTab);
  const subTabs = navItem
    ? getVisibleSettingsTabs(navItem, { canViewOrg })
    : [];
  const headline = navItem?.headline ?? SETTINGS_ABOUT_HEADLINE;

  // Track settings opened
  useEffect(() => {
    trackEvent(SETTINGS_EVENTS.OPENED, {
      initialTab,
    });
  }, []); // Only track once on mount

  useEffect(() => {
    if (initialTab === "communication-agent") onTabChange?.("ai-behavior");
  }, [initialTab, onTabChange]);

  // Track tab changes
  useEffect(() => {
    if (activeTab === "profile") {
      trackEvent(SETTINGS_EVENTS.TAB_VIEWED_GENERAL, {});
    } else if (activeTab === "dictation") {
      trackEvent(SETTINGS_EVENTS.TAB_VIEWED_DICTATION, {});
    } else if (activeTab === "ai-behavior") {
      trackEvent(SETTINGS_EVENTS.TAB_VIEWED_AI_BEHAVIOR, {});
    } else if (activeTab === "notifications") {
      trackEvent(SETTINGS_EVENTS.TAB_VIEWED_NOTIFICATIONS, {});
    } else if (activeTab === "integrations") {
      trackEvent(SETTINGS_EVENTS.TAB_VIEWED_INTEGRATIONS, {});
    } else if (activeTab === "team") {
      trackEvent(SETTINGS_EVENTS.TAB_VIEWED_TEAM, {});
    } else if (activeTab === "refer") {
      trackEvent(REFERRAL_EVENTS.TAB_VIEWED, {});
    } else if (activeTab === "billing") {
      trackEvent(SETTINGS_EVENTS.TAB_VIEWED_BILLING, {});
    } else if (activeTab === "organization") {
      trackEvent(SETTINGS_EVENTS.TAB_VIEWED_GENERAL, {});
    }
  }, [activeTab]);

  return (
    <div className="ui-page-enter flex min-w-0 flex-col h-full bg-background">
      {/* Content */}
      <div
        className="flex-1 overflow-y-auto"
        role="tabpanel"
        id={`settings-panel-${activeTab}`}
        aria-labelledby={`settings-tab-${activeTab}`}
      >
        <div className="w-full max-w-[54rem] px-6 pb-16 pt-10 md:px-10 xl:px-[60px] xl:pt-12">
          <header className="mb-10">
            <SettingsHeadline title={headline.title} turn={headline.turn} />
            {navItem && subTabs.length > 1 && (
              <Tabs
                tabs={subTabs}
                activeTab={activeTab}
                onChange={(tab) => onTabChange?.(tab)}
                ariaLabel={navItem.label}
                variant="pill"
                className="mt-7"
              />
            )}
          </header>
          {activeTab === "profile" && <ProfileSettings user={user} />}
          {activeTab === "voice" && <VoiceSettings onOpenTab={onTabChange} />}
          {activeTab === "dictation" && <DictationSettings />}
          {activeTab === "agents" && (
            <AgentsCodingSettings onOpenTab={onTabChange} />
          )}
          {activeTab === "browsers" && <AgentsBrowserSettings />}
          {activeTab === "ai-behavior" && <AiBehaviorSettings user={user} />}
          {activeTab === "notifications" && <NotificationsSettings />}
          {activeTab === "team" && <TeamSettings />}
          {activeTab === "refer" && <ReferSettings />}
          {activeTab === "billing" && <BillingSettings />}
          {activeTab === "integrations" && (
            <IntegrationsSettings
              onOpenBilling={() => onTabChange?.("billing")}
              onOpenTab={onTabChange}
            />
          )}
          {activeTab === "mcp" && <McpSettings />}
          {activeTab === "organization" && <OrganizationSettings />}
          {activeTab === "about" && <AboutSettings />}
          {activeTab === "support" && (
            <SupportSettings
              user={user}
              onViewRequests={() => onTabChange?.("support-requests")}
            />
          )}
          {activeTab === "support-requests" && (
            <SupportRequestsSettings user={user} />
          )}
        </div>
      </div>
    </div>
  );
}
