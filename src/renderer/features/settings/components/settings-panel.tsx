import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Cancel01Icon,
  Chat01Icon,
  Notification01Icon,
  Plug01Icon,
  SparklesIcon,
  User02Icon,
} from "@hugeicons/core-free-icons";
import { useState } from "react";
import type { AuthUser } from "@shared/types";
import { ProfileSettings } from "./profile-settings";
import { AiBehaviorSettings } from "./ai-behavior-settings";
import { IntegrationsSettings } from "./integrations-settings";
import { SidekickView } from "@renderer/features/sidekick";
import { NotificationsSettings } from "./notifications-settings";
import { Button } from "@renderer/components/ui/button";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";

type TabId =
  | "profile"
  | "ai-behavior"
  | "notifications"
  | "integrations"
  | "communication-agent";

interface Tab {
  id: TabId;
  label: string;
  icon: React.ReactNode;
}

const tabs: Tab[] = [
  {
    id: "profile",
    label: t("Profile"),
    icon: <HugeiconsIcon icon={User02Icon} className="h-4 w-4" />,
  },
  {
    id: "ai-behavior",
    label: t("AI Behavior"),
    icon: <HugeiconsIcon icon={SparklesIcon} className="h-4 w-4" />,
  },
  {
    id: "notifications",
    label: t("Notifications"),
    icon: <HugeiconsIcon icon={Notification01Icon} className="h-4 w-4" />,
  },
  {
    id: "integrations",
    label: t("Connectors"),
    icon: <HugeiconsIcon icon={Plug01Icon} className="h-4 w-4" />,
  },
  {
    id: "communication-agent",
    label: t("Sidekick"),
    icon: <HugeiconsIcon icon={Chat01Icon} className="h-4 w-4" />,
  },
];

interface SettingsPanelProps {
  user: AuthUser | null;
  isOpen: boolean;
  onClose: () => void;
}

export function SettingsPanel({ user, isOpen, onClose }: SettingsPanelProps) {
  const [activeTab, setActiveTab] = useState<TabId>("profile");

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Panel */}
      <div className="fixed inset-y-0 end-0 z-50 flex w-full max-w-md flex-col bg-sidebar border-s border-sidebar-border shadow-xl animate-fade-in">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-sidebar-border px-6 py-4">
          <h2 className="text-lg font-semibold text-foreground">
            {t("Settings")}
          </h2>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label={t("Close")}
            className="text-muted-foreground hover:text-foreground"
          >
            <HugeiconsIcon icon={Cancel01Icon} className="h-5 w-5" />
          </Button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-sidebar-border">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex flex-1 items-center justify-center gap-2 px-4 py-3 text-sm font-medium transition-colors",
                activeTab === tab.id
                  ? "border-b-2 border-primary text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === "profile" && <ProfileSettings user={user} />}
          {activeTab === "ai-behavior" && <AiBehaviorSettings user={user} />}
          {activeTab === "notifications" && <NotificationsSettings />}
          {activeTab === "integrations" && <IntegrationsSettings />}
          {activeTab === "communication-agent" && <SidekickView user={user} />}
        </div>
      </div>
    </>
  );
}
