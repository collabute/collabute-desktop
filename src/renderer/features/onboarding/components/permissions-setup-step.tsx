import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowRight01Icon,
  Notification02Icon,
  Video02Icon,
  CheckmarkSquare02Icon,
  FullScreenIcon,
  GearsIcon,
} from "@hugeicons/core-free-icons";
import { useState, useEffect, useCallback } from "react";
import { Button } from "@renderer/components/ui/button";
import type {
  PermissionState,
  PermissionStatus,
  PermissionType,
} from "@shared/types";
import { isMacPlatform, isWindowsPlatform } from "@renderer/lib/platform";

interface PermissionsSetupStepProps {
  onComplete: () => void;
  /** Optional context message - shown when user is redirected from an action */
  context?: "recording" | "initial";
}

interface PermissionRowProps {
  icon: React.ReactNode;
  label: string;
  description: string;
  status: PermissionStatus;
  required: boolean;
  onRequest: () => void;
  actionLabel?: string;
  disabled?: boolean;
  opensSystemPrefs?: boolean;
}

function PermissionRow({
  icon,
  label,
  description,
  status,
  required,
  onRequest,
  actionLabel,
  disabled = false,
  opensSystemPrefs,
}: PermissionRowProps) {
  const isGranted = status === "granted";

  return (
    <div className="flex items-center justify-between py-4 px-4 rounded-lg border border-border bg-card/50">
      <div className="flex items-start gap-3">
        <div
          className={`mt-0.5 ${isGranted ? "text-primary" : "text-muted-foreground"}`}
        >
          {icon}
        </div>
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-foreground">{label}</span>
            {!required && (
              <span className="text-xs text-muted-foreground">(optional)</span>
            )}
          </div>
          <span className="text-xs text-muted-foreground">{description}</span>
        </div>
      </div>

      {isGranted ? (
        <div className="flex items-center gap-1.5 text-primary">
          <HugeiconsIcon icon={CheckmarkSquare02Icon} className="h-4 w-4" />
          <span className="text-xs font-medium">Granted</span>
        </div>
      ) : (
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => {
            console.log("[PermissionRow] Button clicked for:", label);
            onRequest();
          }}
          className="gap-1.5"
        >
          {opensSystemPrefs && (
            <HugeiconsIcon icon={GearsIcon} className="h-3.5 w-3.5" />
          )}
          {actionLabel ?? (opensSystemPrefs ? "Open Preferences" : "Enable")}
        </Button>
      )}
    </div>
  );
}

export type ScreenRecheckState = "idle" | "checking" | "still-missing";

export function MacScreenPermissionHint({
  recheckState,
  onRecheck,
}: {
  recheckState: ScreenRecheckState;
  onRecheck: () => void;
}) {
  return (
    <div className="px-4 py-3 rounded-lg border border-border/50 bg-muted/30 space-y-2">
      <p className="text-xs text-muted-foreground">
        macOS controls the permission above. Collabute will ask first, then
        open System Settings only if you still need to enable it there.
      </p>
      <p className="text-xs text-muted-foreground">
        If Collabute is not listed yet, click{" "}
        <span className="font-medium text-foreground">+</span> in Privacy &amp;
        Security and add it from your Applications folder.
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={onRecheck}
        disabled={recheckState === "checking"}
      >
        {recheckState === "checking" ? "Checking…" : "I enabled it — re-check"}
      </Button>
      {recheckState === "still-missing" && (
        <p className="text-xs text-destructive">
          Screen &amp; System Audio Recording is still off for Collabute in
          System Settings. After turning it on, you may need to quit and reopen
          Collabute.
        </p>
      )}
    </div>
  );
}

export function NotificationsPermissionHint({
  isDevBuild,
}: {
  isDevBuild: boolean;
}) {
  return (
    <div className="px-4 py-3 rounded-lg border border-border/50 bg-muted/30 space-y-1">
      <p className="text-xs text-muted-foreground">
        macOS tracks notification permission per app. We opened System
        Settings — turn on notifications for{" "}
        <span className="font-medium text-foreground">Collabute</span> there.
        This screen updates automatically once it&apos;s on.
      </p>
      {isDevBuild && (
        <p className="text-xs text-muted-foreground">
          Dev builds can&apos;t register with macOS for notifications, so this
          stays off when running from source — use a packaged build to test
          notifications.
        </p>
      )}
    </div>
  );
}

export function PermissionsSetupStep({
  onComplete,
  context = "initial",
}: PermissionsSetupStepProps) {
  const [permissions, setPermissions] = useState<PermissionState | null>(null);
  const [isPolling, setIsPolling] = useState(false);
  const [requestingPermission, setRequestingPermission] =
    useState<PermissionType | null>(null);
  const [screenRecheckState, setScreenRecheckState] =
    useState<ScreenRecheckState>("idle");
  const [notificationsAttempted, setNotificationsAttempted] = useState(false);
  const isMac = isMacPlatform();
  const isWindows = isWindowsPlatform();

  const isRecordingContext = context === "recording";

  // Load initial permissions
  useEffect(() => {
    async function loadPermissions() {
      const perms = await window.collabute.permissions.check();
      setPermissions(perms);
    }
    loadPermissions();
  }, []);

  // Poll for permission changes (screen recording requires manual toggle in System Preferences)
  useEffect(() => {
    if (!isPolling) return;

    const interval = setInterval(async () => {
      const perms = await window.collabute.permissions.check();
      setPermissions(perms);

      // Stop polling if all required permissions are granted
      const requiredDone =
        perms.microphone === "granted" &&
        (!isMac || perms.screen === "granted");
      if (requiredDone) {
        setIsPolling(false);
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [isPolling]);

  // Listen for permission changes from main process
  useEffect(() => {
    const unsubscribe = window.collabute.permissions.onChanged((state) => {
      setPermissions(state);
    });

    return unsubscribe;
  }, []);

  const handleRequestMicrophone = useCallback(async () => {
    console.log("[PermissionsSetup] Requesting microphone permission...");
    setRequestingPermission("microphone");
    try {
      const result = await window.collabute.permissions.request("microphone");
      console.log("[PermissionsSetup] Microphone request result:", result);
      const perms = await window.collabute.permissions.check();
      console.log("[PermissionsSetup] Updated permissions:", perms);
      setPermissions(perms);
    } catch (error) {
      console.error("[PermissionsSetup] Error requesting microphone:", error);
    } finally {
      setRequestingPermission(null);
    }
  }, []);

  const handleRequestScreen = useCallback(async () => {
    console.log("[PermissionsSetup] Requesting screen permission...");
    setRequestingPermission("screen");
    try {
      const result = await window.collabute.permissions.request("screen");
      console.log("[PermissionsSetup] Screen request result:", result);
      if (isMac) {
        setIsPolling(true);
      }
      const perms = await window.collabute.permissions.check();
      setPermissions(perms);
    } catch (error) {
      console.error("[PermissionsSetup] Error requesting screen:", error);
    } finally {
      setRequestingPermission(null);
    }
  }, [isMac]);

  const handleRequestNotifications = useCallback(async () => {
    console.log("[PermissionsSetup] Requesting notifications permission...");
    setRequestingPermission("notifications");
    try {
      const result =
        await window.collabute.permissions.request("notifications");
      console.log("[PermissionsSetup] Notifications request result:", result);
      const perms = await window.collabute.permissions.check();
      setPermissions(perms);
      setNotificationsAttempted(true);
    } catch (error) {
      console.error(
        "[PermissionsSetup] Error requesting notifications:",
        error
      );
    } finally {
      setRequestingPermission(null);
    }
  }, []);

  const handleScreenRecheck = useCallback(async () => {
    setScreenRecheckState("checking");
    const perms = await window.collabute.permissions.check();
    setPermissions(perms);
    setScreenRecheckState(
      perms.screen === "granted" ? "idle" : "still-missing"
    );
  }, []);

  // Check if required permissions are granted
  const requiredGranted =
    permissions?.microphone === "granted" &&
    (!isMac || permissions?.screen === "granted");

  return (
    <div className="max-w-md mx-auto w-full">
      <div className="mb-8">
        {isRecordingContext && (
          <div className="mb-4 p-3 bg-accent/10 border border-accent/20 text-accent rounded-lg text-sm">
            To start recording, please grant the required permissions below.
          </div>
        )}
        <h1 className="text-2xl font-semibold text-foreground mb-2">
          {isRecordingContext
            ? "Allow meeting audio on your Mac"
            : "Set up recording permissions"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isRecordingContext
            ? "Collabute needs these permissions to capture and transcribe audio from your meetings."
            : "Collabute needs two permissions to record meeting audio and transcribe it for you."}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <PermissionRow
          icon={
            <HugeiconsIcon
              icon={Video02Icon}
              className="h-5 w-5"
              weight="duotone"
            />
          }
          label="Microphone"
          description="Captures your voice during calls"
          status={permissions?.microphone ?? "not-determined"}
          required={true}
          onRequest={handleRequestMicrophone}
          disabled={requestingPermission !== null}
          actionLabel={
            requestingPermission === "microphone" ? "Checking..." : "Enable"
          }
        />

        <PermissionRow
          icon={
            <HugeiconsIcon
              icon={FullScreenIcon}
              className="h-5 w-5"
              weight="duotone"
            />
          }
          label="System Voice Permission"
          description={
            isWindows
              ? "Enable desktop session audio capture when recording starts"
              : "Lets Collabute access audio from meeting apps like Zoom, Meet, and Teams"
          }
          status={permissions?.screen ?? "not-determined"}
          required={isMac}
          onRequest={handleRequestScreen}
          disabled={requestingPermission !== null}
          actionLabel={
            requestingPermission === "screen" ? "Checking..." : "Continue"
          }
          opensSystemPrefs={isMac && permissions?.screen !== "granted"}
        />

        {isMac && permissions?.screen !== "granted" && (
          <MacScreenPermissionHint
            recheckState={screenRecheckState}
            onRecheck={handleScreenRecheck}
          />
        )}

        <PermissionRow
          icon={
            <HugeiconsIcon
              icon={Notification02Icon}
              className="h-5 w-5"
              weight="duotone"
            />
          }
          label="Notifications"
          description="Get reminders before meetings start"
          status={permissions?.notifications ?? "not-determined"}
          required={false}
          onRequest={handleRequestNotifications}
          disabled={requestingPermission !== null}
          actionLabel={
            requestingPermission === "notifications" ? "Checking..." : "Enable"
          }
        />

        {isMac &&
          notificationsAttempted &&
          permissions?.notifications !== "granted" && (
            <NotificationsPermissionHint isDevBuild={import.meta.env.DEV} />
          )}
      </div>

      <div className="mt-8">
        <Button
          onClick={onComplete}
          disabled={!requiredGranted || requestingPermission !== null}
          className="w-full gap-2"
        >
          Continue
          <HugeiconsIcon icon={ArrowRight01Icon} className="h-4 w-4" />
        </Button>

        {!requiredGranted && (
          <p className="mt-3 text-center text-xs text-muted-foreground">
            Please grant the required permissions to continue
          </p>
        )}
      </div>
    </div>
  );
}
