import { useMemo, useState, useEffect, useCallback } from "react";
import {
  UserIcon,
  PlugIcon,
  UsersIcon,
  BuildingsIcon,
  InfoIcon,
  GiftIcon,
  CreditCardIcon,
} from "@phosphor-icons/react";
import type { AuthUser } from "../../../shared/types";
import { OrgPermission } from "../../../shared/types";
import { ProfileSettings } from "./profile-settings";
import { IntegrationsSettings } from "./integrations-settings";
import { TeamSettings } from "./team-settings";
import { OrganizationSettings } from "./organization-settings";
import { AboutSettings } from "./about-settings";
import { ReferSettings } from "./refer-settings";
import { BillingSettings } from "./billing-settings";
import { Tabs, type TabItem } from "../ui/tabs";
import { trackEvent } from "../../lib/analytics/tracker";
import { SETTINGS_EVENTS, REFERRAL_EVENTS } from "../../lib/analytics/events";
import { useMyPermissions } from "../../hooks/use-org-settings";

type TabId =
  | "profile"
  | "integrations"
  | "team"
  | "refer"
  | "billing"
  | "organization"
  | "about";

interface SettingsViewProps {
  user: AuthUser | null;
  onBack: () => void;
  initialTab?: TabId;
}

export function SettingsView({
  user,
  onBack,
  initialTab = "profile",
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);
  const { data: permissions } = useMyPermissions();
  const canViewOrg =
    permissions?.permissions?.includes(OrgPermission.ORG_VIEW) ?? false;

  // No manual prefetch needed — each hook defines its own staleTime/gcTime.
  // Core data (integrations snapshot, org settings) is prefetched at startup in App.tsx.
  // React Query refetchOnWindowFocus handles staleness automatically.

  const tabs = useMemo<TabItem<TabId>[]>(
    () =>
      [
        {
          id: "profile",
          label: "Profile",
          icon: <UserIcon className="h-4 w-4" />,
        },
        { id: "team", label: "Team", icon: <UsersIcon className="h-4 w-4" /> },
        { id: "refer", label: "Refer", icon: <GiftIcon className="h-4 w-4" /> },
        {
          id: "billing",
          label: "Billing",
          icon: <CreditCardIcon className="h-4 w-4" />,
        },
        canViewOrg
          ? {
              id: "organization",
              label: "Organization",
              icon: <BuildingsIcon className="h-4 w-4" />,
            }
          : null,
        {
          id: "integrations",
          label: "Integrations",
          icon: <PlugIcon className="h-4 w-4" />,
        },
        { id: "about", label: "About", icon: <InfoIcon className="h-4 w-4" /> },
      ].filter(Boolean) as TabItem<TabId>[],
    [canViewOrg]
  );

  // Track settings opened
  useEffect(() => {
    trackEvent(SETTINGS_EVENTS.OPENED, {
      initialTab,
    });
  }, []); // Only track once on mount

  // Update tab if initialTab changes
  useEffect(() => {
    const tabExists = tabs.some((tab) => tab.id === initialTab);
    setActiveTab(tabExists ? initialTab : "profile");
  }, [initialTab, tabs]);

  // Track tab changes
  useEffect(() => {
    if (activeTab === "profile") {
      trackEvent(SETTINGS_EVENTS.TAB_VIEWED_GENERAL, {});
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

  const handleTabChange = useCallback(
    (tabId: TabId) => {
      if (activeTab === tabId) return;
      if (tabId === "profile")
        trackEvent(SETTINGS_EVENTS.TAB_VIEWED_GENERAL, {});
      else if (tabId === "integrations")
        trackEvent(SETTINGS_EVENTS.TAB_VIEWED_INTEGRATIONS, {});
      else if (tabId === "team")
        trackEvent(SETTINGS_EVENTS.TAB_VIEWED_TEAM, {});
      else if (tabId === "refer")
        trackEvent(REFERRAL_EVENTS.TAB_VIEWED, {});
      else if (tabId === "billing")
        trackEvent(SETTINGS_EVENTS.TAB_VIEWED_BILLING, {});
      setActiveTab(tabId);
    },
    [activeTab]
  );

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Tab navigation (title/back in topbar) */}
      <div className="px-2 py-2 border-b border-border">
        <Tabs
          tabs={tabs}
          activeTab={activeTab}
          onChange={handleTabChange}
          ariaLabel="Settings sections"
        />
      </div>

      {/* Content */}
      <div
        className="flex-1 overflow-y-auto"
        role="tabpanel"
        id={`settings-panel-${activeTab}`}
        aria-labelledby={`settings-tab-${activeTab}`}
      >
        <div className="max-w-2xl p-6">
          {activeTab === "profile" && <ProfileSettings user={user} />}
          {activeTab === "team" && <TeamSettings />}
          {activeTab === "refer" && <ReferSettings />}
          {activeTab === "billing" && <BillingSettings />}
          {activeTab === "integrations" && <IntegrationsSettings />}
          {activeTab === "organization" && <OrganizationSettings />}
          {activeTab === "about" && <AboutSettings />}
        </div>
      </div>
    </div>
  );
}
