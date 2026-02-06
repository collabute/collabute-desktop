import { useEffect, useState, useCallback } from "react";
import { User, Mail, Building2, LogOut, Check, Laptop, Moon, Sun, RefreshCw, ExternalLink } from "lucide-react";
import type { AuthUser, PermissionState, PermissionStatus } from "../../../shared/types";
import { Button } from "../ui/button";
import {
  Card,
  CardContent,
} from "../ui/card";
import { Avatar, AvatarFallback } from "../ui/avatar";
import { Badge } from "../ui/badge";
import { useTheme, type ThemeMode } from "../../lib/theme/theme-provider";
import { cn } from "../../lib/utils";
import { trackEvent } from "../../lib/analytics/tracker";
import { SETTINGS_EVENTS } from "../../lib/analytics/events";

interface ProfileSettingsProps {
  user: AuthUser | null;
}

interface PermissionItemProps {
  label: string;
  description: string;
  status: PermissionStatus;
  onRequest: () => void;
  opensSystemPrefs?: boolean;
}

function PermissionItem({
  label,
  description,
  status,
  onRequest,
  opensSystemPrefs,
}: PermissionItemProps) {
  const isGranted = status === "granted";
  const isDenied = status === "denied";

  return (
    <div className="flex items-center justify-between py-3">
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-medium text-foreground">{label}</span>
        <span className="text-xs text-muted-foreground">{description}</span>
      </div>
      {isGranted ? (
        <Badge
          variant="secondary"
          className="bg-primary/15 text-primary border-0 gap-1"
        >
          <Check className="h-3 w-3" />
          Granted
        </Badge>
      ) : isDenied ? (
        <Badge
          variant="secondary"
          className="bg-destructive/15 text-destructive border-0 gap-1"
        >
          Denied
        </Badge>
      ) : (
        <Button variant="outline" size="sm" onClick={onRequest} className="gap-1.5">
          {opensSystemPrefs && <ExternalLink className="h-3 w-3" />}
          {opensSystemPrefs ? "Open Preferences" : "Enable"}
        </Button>
      )}
    </div>
  );
}

export function ProfileSettings({ user }: ProfileSettingsProps) {
  const [permissions, setPermissions] = useState<PermissionState | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const { mode, setMode } = useTheme();

  const loadPermissions = useCallback(async () => {
    const perms = await window.collabute.permissions.check();
    setPermissions(perms);
  }, []);

  useEffect(() => {
    loadPermissions();

    // Start monitoring for permission changes
    window.collabute.permissions.startMonitoring();

    // Listen for permission changes
    const unsubscribe = window.collabute.permissions.onChanged((state) => {
      setPermissions(state);
    });

    return () => {
      unsubscribe();
      window.collabute.permissions.stopMonitoring();
    };
  }, [loadPermissions]);

  const handleRefreshPermissions = useCallback(async () => {
    setIsRefreshing(true);
    await loadPermissions();
    setTimeout(() => setIsRefreshing(false), 500);
  }, [loadPermissions]);

  const handleRequestPermission = async (
    type: "microphone" | "screen" | "notifications",
  ) => {
    await window.collabute.permissions.request(type);
    const perms = await window.collabute.permissions.check();
    setPermissions(perms);
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await window.collabute.auth.logout();
    } finally {
      setIsLoggingOut(false);
    }
  };

  const handleThemeChange = (nextMode: ThemeMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    if (nextMode === "light") {
      trackEvent(SETTINGS_EVENTS.CHANGED_THEME_LIGHT, {});
    } else if (nextMode === "dark") {
      trackEvent(SETTINGS_EVENTS.CHANGED_THEME_DARK, {});
    }
  };

  const themeOptions: Array<{
    id: ThemeMode;
    label: string;
    description: string;
    icon: React.ReactNode;
  }> = [
    {
      id: "system",
      label: "System",
      description: "Match macOS appearance",
      icon: <Laptop className="h-4 w-4" />,
    },
    {
      id: "light",
      label: "Light",
      description: "Bright and clear",
      icon: <Sun className="h-4 w-4" />,
    },
    {
      id: "dark",
      label: "Dark",
      description: "Dim and focused",
      icon: <Moon className="h-4 w-4" />,
    },
  ];

  if (!user) {
    return (
      <div className="flex items-center justify-center py-12 text-muted-foreground">
        Not signed in
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* User Info */}
      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          Account
        </h3>
        <Card className="border-border">
          <CardContent className="p-4">
            <div className="flex items-center gap-4">
              <Avatar className="h-14 w-14">
                <AvatarFallback className="bg-gradient-to-br from-primary to-accent text-primary-foreground text-xl font-semibold">
                  {user.name?.[0]?.toUpperCase() || user.email[0].toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <User className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-sm font-medium text-foreground">
                    {user.name || "No name set"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">
                    {user.email}
                  </span>
                </div>
                {user.organizationId && (
                  <div className="flex items-center gap-2">
                    <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground">
                      Organization connected
                    </span>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Appearance */}
      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          Appearance
        </h3>
        <Card className="border-border">
          <CardContent className="p-4 space-y-4">
            <div>
              <div className="text-sm font-medium text-foreground">Theme</div>
              <div className="text-xs text-muted-foreground">
                Choose how Collabute looks on this device.
              </div>
            </div>
            <div
              className="flex items-center gap-1 rounded-lg border border-border bg-muted/40 p-1"
              role="radiogroup"
              aria-label="Theme preference"
            >
              {themeOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={mode === option.id}
                  onClick={() => handleThemeChange(option.id)}
                  className={cn(
                    "flex-1 rounded-md px-3 py-2 text-left transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                    mode === option.id
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground hover:bg-background/60"
                  )}
                >
                  <div className="flex items-center gap-2">
                    {option.icon}
                    <span className="text-sm font-medium">{option.label}</span>
                  </div>
                  <span className="mt-0.5 text-[11px] text-muted-foreground">
                    {option.description}
                  </span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Permissions */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Permissions
          </h3>
          <button
            onClick={handleRefreshPermissions}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
          >
            <RefreshCw className={cn("h-3 w-3", isRefreshing && "animate-spin")} />
            Refresh
          </button>
        </div>
        <Card className="border-border">
          <CardContent className="p-0 divide-y divide-border">
            <div className="px-4">
              <PermissionItem
                label="Microphone"
                description="Required to capture your voice during meetings"
                status={permissions?.microphone ?? "not-determined"}
                onRequest={() => handleRequestPermission("microphone")}
              />
            </div>
            <div className="px-4">
              <PermissionItem
                label="Screen Recording"
                description="Required to capture meeting audio from your system"
                status={permissions?.screen ?? "not-determined"}
                onRequest={() => handleRequestPermission("screen")}
                opensSystemPrefs={permissions?.screen !== "granted"}
              />
            </div>
            <div className="px-4">
              <PermissionItem
                label="Notifications"
                description="Get reminders before your meetings start"
                status={permissions?.notifications ?? "not-determined"}
                onRequest={() => handleRequestPermission("notifications")}
              />
            </div>
          </CardContent>
        </Card>
        {permissions?.screen !== "granted" && (
          <p className="text-xs text-muted-foreground">
            Screen Recording requires manual toggle in System Preferences. Click refresh after enabling.
          </p>
        )}
      </div>

      {/* Logout */}
      <div className="pt-4">
        <Button
          variant="outline"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="w-full gap-2 hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive"
        >
          <LogOut className="h-4 w-4" />
          {isLoggingOut ? "Signing out..." : "Sign out"}
        </Button>
      </div>
    </div>
  );
}
