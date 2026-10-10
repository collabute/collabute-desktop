import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  CheckmarkCircle01Icon,
  Refresh01Icon,
  Logout03Icon,
  SquareArrowUp01Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useRef, useState, useCallback } from "react";
import type {
  AuthUser,
  PermissionState,
  PermissionStatus,
} from "@shared/types";
import { Button } from "@renderer/components/ui/button";
import { Switch } from "@renderer/components/ui/switch";
import { UserAvatar } from "@renderer/components/user-avatar";
import { useTeamMembers } from "@renderer/features/settings/hooks/use-team-queries";
import { useTheme, type ThemeMode } from "@renderer/lib/theme/theme-provider";
import { SettingsRow, SettingsSection } from "./settings-ui";
import { ThemePreviewCards, type ThemeChoice } from "./theme-preview-cards";
import { cn } from "@renderer/lib/utils";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { SETTINGS_EVENTS } from "@renderer/lib/analytics/events";
import { isMacPlatform, isWindowsPlatform } from "@renderer/lib/platform";

interface ProfileSettingsProps {
  user: AuthUser | null;
}

interface PermissionRowProps {
  label: string;
  description: string;
  status: PermissionStatus;
  onRequest: () => void;
  opensSystemPrefs?: boolean;
}

function PermissionRow({
  label,
  description,
  status,
  onRequest,
  opensSystemPrefs,
}: PermissionRowProps) {
  return (
    <SettingsRow
      title={label}
      description={description}
      control={
        status === "granted" ? (
          <span className="inline-flex items-center gap-1.5 text-[13px] text-[var(--tone-mint)]">
            <HugeiconsIcon icon={CheckmarkCircle01Icon} className="size-4" />
            Allowed
          </span>
        ) : (
          <Button variant="outline" size="sm" onClick={onRequest} className="gap-1.5 rounded-full">
            {opensSystemPrefs ? (
              <HugeiconsIcon icon={SquareArrowUp01Icon} weight="regular" className="size-3" />
            ) : null}
            {opensSystemPrefs ? "Open System Settings" : "Allow"}
          </Button>
        )
      }
    />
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

  const themeChoices: ThemeChoice[] = [
    { id: "dark", label: "Night" },
    { id: "light", label: "Paper" },
    { id: "system", label: isWindows ? "Match Windows" : "Match macOS" },
  ];
  const roleLabel = user?.jobTitle?.trim() || formatRole(user?.role);

  if (!user) {
    return (
      <div className="flex items-center justify-center py-12 text-muted-foreground">
        Not signed in
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <SettingsSection label="Account">
        <SettingsRow
          className="py-5"
          title={
            <span className="flex items-center gap-4">
              <UserAvatar
                name={user.name}
                email={user.email}
                image={profileImage}
                className="size-14"
                fallbackClassName="bg-gradient-to-br from-lavender to-accent text-[18px] font-semibold text-white"
              />
              <span className="min-w-0">
                <span className="block truncate text-[16px] text-foreground">
                  {user.name || "No name set"}
                </span>
                <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
                  {[user.email, roleLabel].filter(Boolean).join(" · ")}
                </span>
              </span>
            </span>
          }
          control={
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="rounded-full hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive"
            >
              <HugeiconsIcon icon={Logout03Icon} weight="regular" className="size-3.5" />
              {isLoggingOut ? "Signing out…" : "Sign out"}
            </Button>
          }
        />
      </SettingsSection>

      <SettingsSection label="Appearance">
        <div className="p-4">
          <ThemePreviewCards choices={themeChoices} value={mode} onChange={handleThemeChange} />
        </div>
      </SettingsSection>

      <SettingsSection label="Recording">
        <SettingsRow
          title="Automatically use meeting bots"
          description="Send Collabute’s notetaker to eligible Google Meet and Zoom events on your connected calendar. Desktop audio recording stays off while this is on."
          control={
            <Switch
              checked={meetingBotAutoCaptureEnabled}
              onCheckedChange={handleMeetingBotAutomationToggle}
              disabled={isUpdatingMeetingBotPreference}
              aria-label="Automatically use meeting bots"
            />
          }
        >
          {meetingBotAutomationError ? (
            <p className="mt-2 text-[13px] text-destructive">{meetingBotAutomationError}</p>
          ) : null}
        </SettingsRow>
        <SettingsRow
          title="Auto-start recording"
          description={
            meetingBotAutoCaptureEnabled
              ? "Off while meeting bots are on."
              : "Start recording when a meeting begins, without asking."
          }
          control={
            <Switch
              checked={autoStartRecordingEnabled}
              onCheckedChange={handleAutoStartRecordingToggle}
              disabled={isUpdatingAutoStartPreference || meetingBotAutoCaptureEnabled}
              aria-label="Auto-start recording"
            />
          }
        />
        <SettingsRow
          title="Floating recording pill"
          description="A small overlay you can drag around while a meeting records."
          control={
            <Switch
              checked={recordingPillEnabled}
              onCheckedChange={handleRecordingPillToggle}
              disabled={isUpdatingPillPreference}
              aria-label="Floating recording pill"
            />
          }
        />
      </SettingsSection>

      <SettingsSection
        label="Permissions"
        description={
          isMac && permissions?.screen !== "granted"
            ? "Turn Collabute on under Screen Recording in System Settings, then refresh."
            : undefined
        }
        action={
          <Button
            variant="ghost"
            size="xs"
            onClick={handleRefreshPermissions}
            disabled={isRefreshing}
            className="gap-1.5 rounded-full text-muted-foreground"
            aria-label="Refresh permission status"
          >
            <HugeiconsIcon
              icon={Refresh01Icon}
              weight="regular"
              className={cn("size-3", isRefreshing && "animate-spin")}
            />
            Refresh
          </Button>
        }
      >
        <PermissionRow
          label="Microphone"
          description="Captures your voice during meetings."
          status={permissions?.microphone ?? "not-determined"}
          onRequest={() => handleRequestPermission("microphone")}
        />
        <PermissionRow
          label="Screen recording"
          description={
            isWindows
              ? "Desktop session audio is requested when a recording starts."
              : "Captures meeting audio from your system."
          }
          status={permissions?.screen ?? "not-determined"}
          onRequest={() => handleRequestPermission("screen")}
          opensSystemPrefs={isMac && permissions?.screen !== "granted"}
        />
        <PermissionRow
          label="Notifications"
          description="Reminders before your meetings start."
          status={permissions?.notifications ?? "not-determined"}
          onRequest={() => handleRequestPermission("notifications")}
        />
      </SettingsSection>

      <SettingsSection label="Privacy">
        <SettingsRow
          title="Zero data retention"
          description={RETENTION_DESCRIPTION}
          control={<ZeroRetentionSwitch />}
        />
      </SettingsSection>
    </div>
  );
}

// Copy from collabute.ai's security panel (collabute-landing
// components/marketing/enterprise-ready-section.tsx). Don't claim more here.
const RETENTION_DESCRIPTION =
  "Your data stays under your control and is never used to train external models.";
const RETENTION_REFUSAL = "Sorry, we don’t do that here.";
const RETENTION_NUDGE_MS = 320;
const RETENTION_NOTICE_MS = 2600;

/** A small head-shake, replayable on every try. Skipped under reduced motion. */
function wiggle(element: HTMLElement | null) {
  if (!element || typeof element.animate !== "function") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const easing =
    getComputedStyle(element).getPropertyValue("--ease-overshoot").trim() ||
    "ease-out";
  element.animate(
    [
      { translate: "0 0" },
      { translate: "-3px 0", offset: 0.25 },
      { translate: "2px 0", offset: 0.55 },
      { translate: "-1px 0", offset: 0.8 },
      { translate: "0 0" },
    ],
    { duration: 420, easing }
  );
}

/**
 * Zero retention is locked on. Trying to turn it off gives a little, springs
 * back, and says why; the switch never reports itself as off.
 */
function ZeroRetentionSwitch() {
  const [nudged, setNudged] = useState(false);
  const [noticeVisible, setNoticeVisible] = useState(false);
  const switchRef = useRef<HTMLButtonElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const refuse = () => {
    timers.current.forEach(clearTimeout);
    setNudged(true);
    setNoticeVisible(true);
    wiggle(switchRef.current);
    timers.current = [
      setTimeout(() => setNudged(false), RETENTION_NUDGE_MS),
      setTimeout(() => setNoticeVisible(false), RETENTION_NOTICE_MS),
    ];
  };

  return (
    <span className="flex items-center gap-2.5">
      {/* The card clips overflow, so the refusal replaces the label in place. */}
      <span
        key={noticeVisible ? "refused" : "on"}
        aria-hidden="true"
        className={cn(
          "animate-fade-in whitespace-nowrap text-[13px]",
          noticeVisible ? "font-medium text-foreground" : "text-muted-foreground"
        )}
      >
        {noticeVisible ? RETENTION_REFUSAL : "Always on"}
      </span>
      <button
        ref={switchRef}
        type="button"
        role="switch"
        aria-checked="true"
        aria-label="Zero data retention"
        aria-describedby="zero-retention-why"
        onClick={refuse}
        className={cn(
          "inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none",
          nudged ? "bg-input" : "bg-primary"
        )}
      >
        <span
          className={cn(
            "pointer-events-none block size-4 rounded-full bg-background shadow-sm transition-transform motion-reduce:transition-none",
            nudged
              ? "translate-x-1.5 duration-150 ease-out"
              : "translate-x-4 duration-300 ease-overshoot"
          )}
        />
      </button>
      <span id="zero-retention-why" className="sr-only">
        Zero retention can’t be turned off.
      </span>
      <span role="status" className="sr-only">
        {noticeVisible ? `${RETENTION_REFUSAL} Zero retention stays on.` : ""}
      </span>
    </span>
  );
}

function formatRole(role: string | undefined): string | null {
  if (!role) return null;
  return role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();
}
