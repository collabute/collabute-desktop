import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  AiBrain04Icon,
  CheckmarkSquare02Icon,
  Refresh01Icon,
  LaptopIcon,
  Logout03Icon,
  Moon01Icon,
  SquareArrowUp01Icon,
  Sun01Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useState, useCallback } from "react";
import type {
  AuthUser,
  BehaviorAdaptationProfile,
  PermissionState,
  PermissionStatus,
} from "@shared/types";
import { Button } from "@renderer/components/ui/button";
import { Card, CardContent } from "@renderer/components/ui/card";
import { Badge } from "@renderer/components/ui/badge";
import { Switch } from "@renderer/components/ui/switch";
import { UserAvatar } from "@renderer/components/user-avatar";
import { useTeamMembers } from "@renderer/features/settings/hooks/use-team-queries";
import { useTheme, type ThemeMode } from "@renderer/lib/theme/theme-provider";
import { cn } from "@renderer/lib/utils";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { SETTINGS_EVENTS } from "@renderer/lib/analytics/events";
import { isMacPlatform, isWindowsPlatform } from "@renderer/lib/platform";
import {
  formatTrustHeading,
  formatTrustPolicy,
  getTrustReasonLines,
} from "@renderer/features/settings/lib/trust-profile";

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
          className="bg-success/15 text-success border-0 gap-1"
        >
          <HugeiconsIcon icon={CheckmarkSquare02Icon} className="h-3 w-3" />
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
        <Button
          variant="outline"
          size="sm"
          onClick={onRequest}
          className="gap-1.5"
        >
          {opensSystemPrefs && (
            <HugeiconsIcon
              icon={SquareArrowUp01Icon}
              weight="regular"
              className="h-3 w-3"
            />
          )}
          {opensSystemPrefs ? "Open Preferences" : "Enable"}
        </Button>
      )}
    </div>
  );
}

export function ProfileSettings({ user }: ProfileSettingsProps) {
  const [permissions, setPermissions] = useState<PermissionState | null>(null);
  const [autoStartRecordingEnabled, setAutoStartRecordingEnabled] =
    useState(false);
  const [isUpdatingAutoStartPreference, setIsUpdatingAutoStartPreference] =
    useState(false);
  const [meetingBotAutoCaptureEnabled, setMeetingBotAutoCaptureEnabled] =
    useState(false);
  const [isUpdatingMeetingBotPreference, setIsUpdatingMeetingBotPreference] =
    useState(false);
  const [meetingBotAutomationError, setMeetingBotAutomationError] = useState<
    string | null
  >(null);
  const [recordingPillEnabled, setRecordingPillEnabled] = useState(true);
  const [isUpdatingPillPreference, setIsUpdatingPillPreference] =
    useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [behaviorProfile, setBehaviorProfile] =
    useState<BehaviorAdaptationProfile | null>(null);
  const [isTrustLoading, setIsTrustLoading] = useState(true);
  const { mode, setMode } = useTheme();
  const isMac = isMacPlatform();
  const isWindows = isWindowsPlatform();
  const { data: teamMembers = [] } = useTeamMembers({ enabled: Boolean(user?.id) });
  const profileImage =
    user?.image ??
    teamMembers.find((member) => member.userId === user?.id)?.image ??
    null;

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

  useEffect(() => {
    let mounted = true;
    void window.collabute.ui
      .getPreferences()
      .then((preferences) => {
        if (mounted) {
          setAutoStartRecordingEnabled(preferences.autoStartRecordingEnabled);
          setMeetingBotAutoCaptureEnabled(
            preferences.meetingBotAutoCaptureEnabled
          );
          setRecordingPillEnabled(preferences.recordingPillEnabled);
        }
      })
      .catch(() => {
        // Keep default when preferences are temporarily unavailable.
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleMeetingBotAutomationToggle = async (enabled: boolean) => {
    if (isUpdatingMeetingBotPreference) return;

    if (
      enabled &&
      !window.confirm(
        "Collabute will automatically send a notetaker to eligible Google Meet and Zoom events on your connected calendar. Local desktop recording will be turned off. Make sure meeting participants are informed as required. Continue?"
      )
    ) {
      return;
    }

    setMeetingBotAutomationError(null);
    setIsUpdatingMeetingBotPreference(true);
    try {
      const result = await window.collabute.meetingCapture.setAutomation({
        enabled,
        acceptDisclosure: enabled,
      });
      if (!result.success) {
        setMeetingBotAutomationError(
          result.error ??
            (result.consentRequired
              ? "Please review and accept the meeting bot disclosure."
              : "Meeting bot automation could not be updated.")
        );
        return;
      }

      setMeetingBotAutoCaptureEnabled(result.enabled ?? enabled);
      if (enabled) {
        setAutoStartRecordingEnabled(false);
      }
    } catch {
      setMeetingBotAutomationError(
        "Meeting bot automation could not be updated. Please try again."
      );
    } finally {
      setIsUpdatingMeetingBotPreference(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    setIsTrustLoading(true);
    void window.collabute.behavior
      .getProfile()
      .then((profile) => {
        if (mounted) {
          setBehaviorProfile(profile);
        }
      })
      .catch(() => {
        if (mounted) {
          setBehaviorProfile(null);
        }
      })
      .finally(() => {
        if (mounted) {
          setIsTrustLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const handleRefreshPermissions = useCallback(async () => {
    setIsRefreshing(true);
    await loadPermissions();
    setTimeout(() => setIsRefreshing(false), 500);
  }, [loadPermissions]);

  const handleRequestPermission = async (
    type: "microphone" | "screen" | "notifications"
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

  const handleAutoStartRecordingToggle = async (enabled: boolean) => {
    if (isUpdatingAutoStartPreference) return;
    setAutoStartRecordingEnabled(enabled);
    setIsUpdatingAutoStartPreference(true);
    try {
      const updated = await window.collabute.ui.setPreferences({
        autoStartRecordingEnabled: enabled,
      });
      setAutoStartRecordingEnabled(updated.autoStartRecordingEnabled);
    } catch {
      setAutoStartRecordingEnabled((prev) => !prev);
    } finally {
      setIsUpdatingAutoStartPreference(false);
    }
  };

  const handleRecordingPillToggle = async (enabled: boolean) => {
    if (isUpdatingPillPreference) return;
    setRecordingPillEnabled(enabled);
    setIsUpdatingPillPreference(true);
    try {
      const updated = await window.collabute.ui.setPreferences({
        recordingPillEnabled: enabled,
      });
      setRecordingPillEnabled(updated.recordingPillEnabled);
    } catch {
      setRecordingPillEnabled((prev) => !prev);
    } finally {
      setIsUpdatingPillPreference(false);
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
      icon: (
        <HugeiconsIcon icon={LaptopIcon} weight="regular" className="h-4 w-4" />
      ),
    },
    {
      id: "light",
      label: "Light",
      description: "Bright and clear",
      icon: (
        <HugeiconsIcon icon={Sun01Icon} weight="regular" className="h-4 w-4" />
      ),
    },
    {
      id: "dark",
      label: "Dark",
      description: "Dim and focused",
      icon: (
        <HugeiconsIcon icon={Moon01Icon} weight="regular" className="h-4 w-4" />
      ),
    },
  ];
  const trust = behaviorProfile?.trust ?? null;
  const trustReasons = trust ? getTrustReasonLines(trust) : [];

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
        <h3 className="text-label">Account</h3>
        <Card className="border-border py-0">
          <CardContent className="p-4">
            <div className="flex items-center gap-4">
              <UserAvatar
                name={user.name}
                email={user.email}
                image={profileImage}
                className="h-14 w-14"
                fallbackClassName="bg-gradient-to-br from-primary to-accent text-primary-foreground text-xl font-semibold"
              />
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {user.name || "No name set"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">
                    {user.email}
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* AI Autonomy */}
      <div className="flex flex-col gap-3">
        <h3 className="text-label">AI Autonomy</h3>
        <Card className="border-border py-0">
          <CardContent className="p-4 space-y-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <HugeiconsIcon
                  icon={AiBrain04Icon}
                  weight="regular"
                  className="h-5 w-5"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-foreground">
                  {trust
                    ? formatTrustHeading(trust)
                    : "Collabute's confidence with you: Learning — here's why."}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {trust
                    ? `${trust.score}/100 · ${formatTrustPolicy(trust.policy)}`
                    : isTrustLoading
                      ? "Loading your review history."
                      : "Review suggestions in chat and task previews to build a score."}
                </div>
              </div>
              {trust && (
                <Badge variant="secondary" className="shrink-0 border-0">
                  {trust.level}
                </Badge>
              )}
            </div>

            {trust && (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                    <div className="text-xs text-muted-foreground">
                      Accepted
                    </div>
                    <div className="text-sm font-medium text-foreground">
                      {trust.outcomes.accepted}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                    <div className="text-xs text-muted-foreground">Edited</div>
                    <div className="text-sm font-medium text-foreground">
                      {trust.outcomes.edited}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                    <div className="text-xs text-muted-foreground">
                      Dismissed
                    </div>
                    <div className="text-sm font-medium text-foreground">
                      {trust.outcomes.dismissed}
                    </div>
                  </div>
                </div>
                <div className="space-y-1.5">
                  {trustReasons.map((reason) => (
                    <div
                      key={reason}
                      className="flex gap-2 text-xs text-muted-foreground"
                    >
                      <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-muted-foreground/60" />
                      <span>{reason}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Appearance */}
      <div className="flex flex-col gap-3">
        <h3 className="text-label">Appearance</h3>
        <Card className="border-border py-0">
          <CardContent className="p-4 space-y-4">
            <div>
              <div className="text-sm font-medium text-foreground">Theme</div>
              <div className="text-xs text-muted-foreground">
                Choose how Collabute looks on this device.
              </div>
            </div>
            <div
              className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-muted/40 p-1"
              role="radiogroup"
              aria-label="Theme preference"
            >
              {themeOptions.map((option) => {
                const isActive = mode === option.id;

                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    onClick={() => handleThemeChange(option.id)}
                    className={cn(
                      "rounded-lg border px-3 py-2.5 text-left transition-all",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      isActive
                        ? "border-transparent bg-foreground text-background shadow-sm"
                        : "border-transparent text-muted-foreground hover:border-border/70 hover:bg-background/70 hover:text-foreground"
                    )}
                  >
                    <div className="flex items-center gap-2">
                      {option.icon}
                      <span className="text-sm font-medium">
                        {option.label}
                      </span>
                    </div>
                    <span
                      className={cn(
                        "mt-0.5 block text-[11px]",
                        isActive
                          ? "text-background/70"
                          : "text-muted-foreground"
                      )}
                    >
                      {option.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recording */}
      <div className="flex flex-col gap-3">
        <h3 className="text-label">Recording</h3>
        <Card className="border-border py-0">
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium text-foreground">
                  Automatically use meeting bots
                </span>
                <span className="text-xs text-muted-foreground">
                  Send Collabute's notetaker to eligible Google Meet and Zoom
                  events on your connected calendar. Desktop audio recording
                  stays off while this is enabled.
                </span>
                {meetingBotAutomationError && (
                  <span className="text-xs text-destructive">
                    {meetingBotAutomationError}
                  </span>
                )}
              </div>
              <Switch
                checked={meetingBotAutoCaptureEnabled}
                onCheckedChange={handleMeetingBotAutomationToggle}
                disabled={isUpdatingMeetingBotPreference}
                aria-label="Toggle automatic meeting bots"
              />
            </div>
          </CardContent>
        </Card>
        <Card className="border-border py-0">
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col">
                <span className="text-sm font-medium text-foreground">
                  Auto-start recording
                </span>
                <span className="text-xs text-muted-foreground">
                  {meetingBotAutoCaptureEnabled
                    ? "Disabled while automatic meeting bots are enabled."
                    : "Start recording automatically when a meeting begins, without asking."}
                </span>
              </div>
              <Switch
                checked={autoStartRecordingEnabled}
                onCheckedChange={handleAutoStartRecordingToggle}
                disabled={
                  isUpdatingAutoStartPreference || meetingBotAutoCaptureEnabled
                }
                aria-label="Toggle auto-start recording"
              />
            </div>
          </CardContent>
        </Card>
        <Card className="border-border py-0">
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col">
                <span className="text-sm font-medium text-foreground">
                  Floating recording pill
                </span>
                <span className="text-xs text-muted-foreground">
                  Show a draggable macOS overlay while a meeting is recording.
                </span>
              </div>
              <Switch
                checked={recordingPillEnabled}
                onCheckedChange={handleRecordingPillToggle}
                disabled={isUpdatingPillPreference}
                aria-label="Toggle floating recording pill"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Permissions */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="text-label">Permissions</h3>
          <Button
            variant="ghost"
            size="xs"
            onClick={handleRefreshPermissions}
            disabled={isRefreshing}
            className="gap-1.5 text-muted-foreground"
            aria-label="Refresh permission status"
          >
            <HugeiconsIcon
              icon={Refresh01Icon}
              weight="regular"
              className={cn("h-3 w-3", isRefreshing && "animate-spin")}
            />
            Refresh
          </Button>
        </div>
        <Card className="border-border py-0">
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
                description={
                  isWindows
                    ? "Desktop session audio is requested when a recording starts"
                    : "Required to capture meeting audio from your system"
                }
                status={permissions?.screen ?? "not-determined"}
                onRequest={() => handleRequestPermission("screen")}
                opensSystemPrefs={isMac && permissions?.screen !== "granted"}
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
        {isMac && permissions?.screen !== "granted" && (
          <p className="text-xs text-muted-foreground">
            Screen Recording requires manual toggle in System Settings. Click
            refresh after enabling.
          </p>
        )}
      </div>

      {/* Logout */}
      <div className="pt-2 mt-2">
        <Button
          variant="outline"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="w-full gap-2 hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive"
        >
          <HugeiconsIcon
            icon={Logout03Icon}
            weight="regular"
            className="h-4 w-4"
          />
          {isLoggingOut ? "Signing out..." : "Sign out"}
        </Button>
      </div>
    </div>
  );
}
