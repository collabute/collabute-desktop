import { useMemo, useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { UserIcon, PlugIcon, UsersIcon, BuildingsIcon, InfoIcon } from "@phosphor-icons/react";
import type { AuthUser } from "../../../shared/types";
import { OrgPermission } from "../../../shared/types";
import { ProfileSettings } from "./profile-settings";
import { IntegrationsSettings } from "./integrations-settings";
import { TeamSettings } from "./team-settings";
import { OrganizationSettings } from "./organization-settings";
import { AboutSettings } from "./about-settings";
import { cn } from "../../lib/utils";
import { trackEvent } from "../../lib/analytics/tracker";
import { SETTINGS_EVENTS } from "../../lib/analytics/events";
import { useMyPermissions, ORG_QUERY_KEYS } from "../../hooks/use-org-settings";
import { linearKeys } from "../../hooks/use-external-task-queries";
import { slackKeys } from "../../hooks/use-slack-queries";

type TabId = "profile" | "integrations" | "team" | "organization" | "about";

interface Tab {
  id: TabId;
  label: string;
  icon: React.ReactNode;
}

interface SettingsViewProps {
  user: AuthUser | null;
  onBack: () => void;
  initialTab?: TabId;
}

export function SettingsView({ user, onBack: _onBack, initialTab = "profile" }: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);
  const queryClient = useQueryClient();
  const { data: permissions } = useMyPermissions();
  const canViewOrg = permissions?.permissions?.includes(OrgPermission.ORG_VIEW) ?? false;

  // Prefetch integration statuses on mount so clicking "Integrations" tab is instant
  useEffect(() => {
    queryClient.prefetchQuery({
      queryKey: linearKeys.status(),
      queryFn: () => window.collabute.linear.getStatus(),
    });
    queryClient.prefetchQuery({
      queryKey: linearKeys.teams(),
      queryFn: () => window.collabute.linear.getTeams(),
    });
    queryClient.prefetchQuery({
      queryKey: slackKeys.status(),
      queryFn: () => window.collabute.slack.getStatus(),
    });
  }, [queryClient]);

  // Prefetch org data on mount so clicking "Organization" tab is instant
  useEffect(() => {
    if (!canViewOrg) return;

    queryClient.prefetchQuery({
      queryKey: ORG_QUERY_KEYS.orgSettings,
      queryFn: () => window.collabute.org.getSettings(),
      staleTime: 5 * 60 * 1000,
    });
    queryClient.prefetchQuery({
      queryKey: [...ORG_QUERY_KEYS.orgActivityLog, { limit: 20 }],
      queryFn: () => window.collabute.org.getActivityLog({ limit: 20 }),
      staleTime: 60 * 1000,
    });
  }, [canViewOrg, queryClient]);

  const tabs = useMemo<Tab[]>(
    () =>
      [
        { id: "profile", label: "Profile", icon: <UserIcon className="h-4 w-4" /> },
        { id: "team", label: "Team", icon: <UsersIcon className="h-4 w-4" /> },
        canViewOrg
          ? {
              id: "organization",
              label: "Organization",
              icon: <BuildingsIcon className="h-4 w-4" />,
            }
          : null,
        { id: "integrations", label: "Integrations", icon: <PlugIcon className="h-4 w-4" /> },
        { id: "about", label: "About", icon: <InfoIcon className="h-4 w-4" /> },
      ].filter(Boolean) as Tab[],
    [canViewOrg],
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
    } else if (activeTab === "organization") {
      trackEvent(SETTINGS_EVENTS.TAB_VIEWED_GENERAL, {});
    }
  }, [activeTab]);

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Header */}
      <div className="flex items-center gap-4 px-6 py-4 border-b border-border">
        <h1 className="text-xl font-semibold text-foreground">Settings</h1>
      </div>

      {/* Tab navigation */}
      <div className="flex gap-1 px-6 py-3 border-b border-border">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              if (activeTab !== tab.id) {
                // Track tab switch
                if (tab.id === "profile") {
                  trackEvent(SETTINGS_EVENTS.TAB_VIEWED_GENERAL, {});
                } else if (tab.id === "integrations") {
                  trackEvent(SETTINGS_EVENTS.TAB_VIEWED_INTEGRATIONS, {});
                } else if (tab.id === "team") {
                  trackEvent(SETTINGS_EVENTS.TAB_VIEWED_TEAM, {});
                }
              }
              setActiveTab(tab.id);
            }}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors",
              activeTab === tab.id
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
            )}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-2xl p-6">
          {activeTab === "profile" && <ProfileSettings user={user} />}
          {activeTab === "team" && <TeamSettings />}
          {activeTab === "integrations" && <IntegrationsSettings />}
          {activeTab === "organization" && <OrganizationSettings />}
          {activeTab === "about" && <AboutSettings />}
        </div>
      </div>
    </div>
  );
}
