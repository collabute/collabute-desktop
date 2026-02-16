import { useState } from "react";
import { XIcon, UserIcon, PlugIcon } from "@phosphor-icons/react";
import type { AuthUser } from "../../../shared/types";
import { ProfileSettings } from "./profile-settings";
import { IntegrationsSettings } from "./integrations-settings";
import { Button } from "../ui/button";
import { cn } from "../../lib/utils";

type TabId = "profile" | "integrations";

interface Tab {
  id: TabId;
  label: string;
  icon: React.ReactNode;
}

const tabs: Tab[] = [
  { id: "profile", label: "Profile", icon: <UserIcon className="h-4 w-4" /> },
  {
    id: "integrations",
    label: "Integrations",
    icon: <PlugIcon className="h-4 w-4" />,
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
      <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-sidebar border-l border-sidebar-border shadow-xl animate-fade-in">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-sidebar-border px-6 py-4">
          <h2 className="text-lg font-semibold text-foreground">Settings</h2>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
          >
            <XIcon className="h-5 w-5" />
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
                  : "text-muted-foreground hover:text-foreground",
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
          {activeTab === "integrations" && <IntegrationsSettings />}
        </div>
      </div>
    </>
  );
}
