import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowRight01Icon,
  BeltIcon,
  Video02Icon,
  CheckmarkCircle01Icon,
  FullScreenIcon,
  GearsIcon,
} from "@hugeicons/core-free-icons";
import { useState, useEffect, useCallback } from "react";
import { Button } from "../ui/button";
import type { PermissionState, PermissionStatus } from "../../../shared/types";
import { isMacPlatform, isWindowsPlatform } from "../../lib/platform";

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
  opensSystemPrefs?: boolean;
}

function PermissionRow({
  icon,
  label,
  description,
  status,
  required,
  onRequest,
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
          <HugeiconsIcon
            icon={CheckmarkCircle01Icon}
            className="h-4 w-4"
            weight="fill"
          />
          <span className="text-xs font-medium">Granted</span>
        </div>
      ) : (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            console.log("[PermissionRow] Button clicked for:", label);
            onRequest();
          }}
          className="gap-1.5"
        >
          {opensSystemPrefs && (
            <HugeiconsIcon icon={GearsIcon} className="h-3.5 w-3.5" />
          )}
          {opensSystemPrefs ? "Open Preferences" : "Enable"}
        </Button>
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
    try {
      const result = await window.collabute.permissions.request("microphone");
      console.log("[PermissionsSetup] Microphone request result:", result);
      const perms = await window.collabute.permissions.check();
      console.log("[PermissionsSetup] Updated permissions:", perms);
      setPermissions(perms);
    } catch (error) {
      console.error("[PermissionsSetup] Error requesting microphone:", error);
    }
  }, []);

  const handleRequestScreen = useCallback(async () => {
    console.log("[PermissionsSetup] Requesting screen permission...");
    try {
      const result = await window.collabute.permissions.request("screen");
      console.log("[PermissionsSetup] Screen request result:", result);
      // macOS requires manual toggle in System Settings.
      if (isMac) {
        setIsPolling(true);
      } else {
        const perms = await window.collabute.permissions.check();
        setPermissions(perms);
      }
    } catch (error) {
      console.error("[PermissionsSetup] Error requesting screen:", error);
    }
  }, [isMac]);

  const handleRequestNotifications = useCallback(async () => {
    console.log("[PermissionsSetup] Requesting notifications permission...");
    try {
      const result =
        await window.collabute.permissions.request("notifications");
      console.log("[PermissionsSetup] Notifications request result:", result);
      const perms = await window.collabute.permissions.check();
      setPermissions(perms);
    } catch (error) {
      console.error(
        "[PermissionsSetup] Error requesting notifications:",
        error
      );
    }
  }, []);

  const handleRefresh = useCallback(async () => {
    const perms = await window.collabute.permissions.check();
    setPermissions(perms);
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
          {isRecordingContext ? "Permissions Required" : "App Permissions"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isRecordingContext
            ? "Collabute needs these permissions to capture audio from your meetings."
            : "Collabute needs a few permissions to record and transcribe your meetings."}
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
          description="Capture your voice during meetings"
          status={permissions?.microphone ?? "not-determined"}
          required={true}
          onRequest={handleRequestMicrophone}
        />

        <PermissionRow
          icon={
            <HugeiconsIcon
              icon={FullScreenIcon}
              className="h-5 w-5"
              weight="duotone"
            />
          }
          label={isWindows ? "System Audio Capture" : "Screen Recording"}
          description={
            isWindows
              ? "Enable desktop session audio capture when recording starts"
              : "Capture system audio from meetings"
          }
          status={permissions?.screen ?? "not-determined"}
          required={isMac}
          onRequest={handleRequestScreen}
          opensSystemPrefs={isMac && permissions?.screen !== "granted"}
        />

        <PermissionRow
          icon={
            <HugeiconsIcon
              icon={BeltIcon}
              className="h-5 w-5"
              weight="duotone"
            />
          }
          label="Notifications"
          description="Get reminders before meetings start"
          status={permissions?.notifications ?? "not-determined"}
          required={false}
          onRequest={handleRequestNotifications}
        />
      </div>

      {/* Refresh status hint for macOS screen recording */}
      {isMac && permissions?.screen !== "granted" && (
        <div className="mt-4 flex items-center justify-center gap-2">
          <button
            onClick={handleRefresh}
            className="text-xs text-muted-foreground hover:text-foreground underline-offset-2 hover:underline transition-colors"
          >
            Refresh status after enabling in System Settings
          </button>
        </div>
      )}

      <div className="mt-8">
        <Button
          onClick={onComplete}
          disabled={!requiredGranted}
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
