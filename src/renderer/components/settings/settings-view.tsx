import { useState, useEffect } from "react";
import { User, Plug, Users } from "lucide-react";
import type { AuthUser } from "../../../shared/types";
import { ProfileSettings } from "./profile-settings";
import { IntegrationsSettings } from "./integrations-settings";
import { TeamSettings } from "./team-settings";
import { cn } from "../../lib/utils";

type TabId = "profile" | "integrations" | "team";

interface Tab {
  id: TabId;
  label: string;
  icon: React.ReactNode;
}

const tabs: Tab[] = [
  { id: "profile", label: "Profile", icon: <User className="h-4 w-4" /> },
  { id: "team", label: "Team", icon: <Users className="h-4 w-4" /> },
  { id: "integrations", label: "Integrations", icon: <Plug className="h-4 w-4" /> },
];

interface SettingsViewProps {
  user: AuthUser | null;
  onBack: () => void;
  initialTab?: TabId;
}

export function SettingsView({ user, onBack: _onBack, initialTab = "profile" }: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);
  
  // Update tab if initialTab changes
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Header */}
      <div className="flex items-center gap-4 px-6 py-4 border-b border-neutral-800">
        <h1 className="text-xl font-semibold text-white">Settings</h1>
      </div>

      {/* Tab navigation */}
      <div className="flex gap-1 px-6 py-3 border-b border-neutral-800">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors",
              activeTab === tab.id
                ? "bg-neutral-800 text-white"
                : "text-neutral-400 hover:text-white hover:bg-neutral-800/50"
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
        </div>
      </div>
    </div>
  );
}
