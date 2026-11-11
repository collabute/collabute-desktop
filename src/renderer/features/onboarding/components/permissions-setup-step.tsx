import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowRight01Icon,
  Notification02Icon,
  Video02Icon,
  FullScreenIcon,
  GearsIcon,
} from "@hugeicons/core-free-icons";
import { useState, useEffect, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Button } from "@renderer/components/ui/button";
import { OnboardingHeadline } from "./onboarding-shell";
import type {
  PermissionState,
  PermissionStatus,
  PermissionType,
} from "@shared/types";
import {
  isMacPlatform,
  isWindowsMicBlocked,
  isWindowsPlatform,
} from "@renderer/lib/platform";
import { t } from "@renderer/lib/i18n";
import { renderSlots } from "../lib/render-slots";
import { SWAP } from "../lib/motion";
import { DrawnCheck } from "./drawn-check";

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

export function PermissionRow({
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
    <div className="flex items-center justify-between gap-4 px-4 py-4">
      <div className="flex min-w-0 items-start gap-3.5">
        <div
          className={`flex size-9 shrink-0 items-center justify-center rounded-[10px] border transition-colors duration-500 ${isGranted ? "border-success/30 bg-success/10 text-success" : "border-border bg-muted/60 text-muted-foreground"}`}
        >
          {icon}
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="text-[14px] font-medium text-foreground">
              {label}
            </span>
            {!required && (
              <span className="rounded-full bg-muted px-1.5 py-px text-[10.5px] text-muted-foreground">
                {t("Optional")}
              </span>
            )}
          </div>
          <span className="text-[12.5px] leading-5 text-muted-foreground">
            {description}
          </span>
        </div>
      </div>

      {/* popLayout: the badge takes the button's place without the row
          jumping while both are briefly on screen. */}
      <AnimatePresence mode="popLayout" initial={false}>
        {isGranted ? (
          <motion.div
            key="allowed"
            {...SWAP}
            className="flex shrink-0 items-center gap-1.5 text-success"
          >
            <DrawnCheck />
            <span className="text-xs font-medium">{t("Allowed")}</span>
          </motion.div>
        ) : (
          <motion.div key="request" {...SWAP} className="shrink-0">
            <Button
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => {
                console.log("[PermissionRow] Button clicked for:", label);
                onRequest();
              }}
              className="gap-1.5 rounded-full px-3.5 transition-transform duration-150 ease-out active:scale-[0.96]"
            >
              {opensSystemPrefs && (
                <HugeiconsIcon icon={GearsIcon} className="h-3.5 w-3.5" />
              )}
              {actionLabel ??
                (opensSystemPrefs ? t("Open Preferences") : t("Enable"))}
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Says plainly that Windows blocks the mic, and where to turn it on. */
export function WindowsMicBlockedNotice({
  onOpenSettings,
  disabled,
}: {
  onOpenSettings: () => void;
  disabled?: boolean;
}) {
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-4 rounded-[12px] border border-border bg-muted/40 px-4 py-3"
    >
      <div>
        <p className="text-[13px] font-medium text-foreground">
          {t("Windows is blocking the microphone")}
        </p>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
          {t(
            "Open Windows Settings, go to Privacy & security › Microphone, and turn on Microphone access and Let desktop apps access your microphone. Then come back here."
          )}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="shrink-0 rounded-full"
        disabled={disabled}
        onClick={onOpenSettings}
      >
        {t("Open microphone settings")}
      </Button>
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
    <div className="mx-4 mb-4 space-y-2 rounded-[12px] border border-border bg-muted/40 px-4 py-3">
      <p className="text-xs leading-5 text-muted-foreground">
        {t(
          "macOS controls the permission above. Collabute will ask first, then open System Settings only if you still need to enable it there."
        )}
      </p>
      <p className="text-xs leading-5 text-muted-foreground">
        {renderSlots(
          t(
            "If Collabute is not listed yet, click {plus} in Privacy & Security and add it from your Applications folder."
          ),
          { plus: <span className="font-medium text-foreground">+</span> }
        )}
      </p>
      <Button
        variant="outline"
        size="sm"
        className="rounded-full"
        onClick={onRecheck}
        disabled={recheckState === "checking"}
      >
        {recheckState === "checking"
          ? t("Checking…")
          : t("I enabled it — re-check")}
      </Button>
      {recheckState === "still-missing" && (
        <p className="text-xs text-destructive">
          {t(
            "Screen & System Audio Recording is still off for Collabute in System Settings. After turning it on, you may need to quit and reopen Collabute."
          )}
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
    <div className="mx-4 mb-4 space-y-1 rounded-[12px] border border-border bg-muted/40 px-4 py-3">
      <p className="text-xs text-muted-foreground">
        {renderSlots(
          t(
            "macOS tracks notification permission per app. We opened System Settings — turn on notifications for {app} there. This screen updates automatically once it's on."
          ),
          {
            app: <span className="font-medium text-foreground">Collabute</span>,
          }
        )}
      </p>
      {isDevBuild && (
        <p className="text-xs text-muted-foreground">
          {t(
            "Dev builds can't register with macOS for notifications, so this stays off when running from source — use a packaged build to test notifications."
          )}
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

  // Listen for permission changes from main process. Holding a monitoring
  // reference keeps main's 2s poll running while this step is open.
  useEffect(() => {
    void window.collabute.permissions.startMonitoring();
    const unsubscribe = window.collabute.permissions.onChanged((state) => {
      setPermissions(state);
    });

    return () => {
      unsubscribe();
      void window.collabute.permissions.stopMonitoring();
    };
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
    <div className="w-full">
      {isRecordingContext && (
        <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-accent/12 px-3 py-1.5 text-[12.5px] font-medium text-lavender">
          <span className="size-1.5 rounded-full bg-recording" />
          {t("Allow these, then start your recording again.")}
        </div>
      )}
      <OnboardingHeadline
        title={
          isRecordingContext
            ? t("Allow meeting audio.")
            : t("Let Collabute listen.")
        }
        turn={
          isRecordingContext
            ? t("Then press record.")
            : t("Only when you say so.")
        }
        lede={
          isRecordingContext
            ? t(
                "Collabute needs these to capture and transcribe your meetings."
              )
            : t(
                "Two permissions so Collabute can hear your calls and write them up. No bot joins your meetings."
              )
        }
      />

      <div className="mt-8 divide-y divide-border overflow-hidden rounded-[18px] border border-border bg-card">
        <PermissionRow
          icon={
            <HugeiconsIcon
              icon={Video02Icon}
              className="h-5 w-5"
              weight="duotone"
            />
          }
          label={t("Microphone")}
          description={t("Hears your side of the call")}
          status={permissions?.microphone ?? "not-determined"}
          required={true}
          onRequest={handleRequestMicrophone}
          disabled={requestingPermission !== null}
          actionLabel={
            requestingPermission === "microphone" ? t("Checking…") : t("Enable")
          }
        />

        {isWindows && isWindowsMicBlocked(permissions?.microphone) && (
          <div className="px-4 pb-4">
            <WindowsMicBlockedNotice
              onOpenSettings={() => void handleRequestMicrophone()}
              disabled={requestingPermission !== null}
            />
          </div>
        )}

        <PermissionRow
          icon={
            <HugeiconsIcon
              icon={FullScreenIcon}
              className="h-5 w-5"
              weight="duotone"
            />
          }
          label={t("System audio")}
          description={
            isWindows
              ? t("Enable desktop session audio capture when recording starts")
              : t("Hears the other side of Zoom, Meet and Teams calls")
          }
          status={permissions?.screen ?? "not-determined"}
          required={isMac}
          onRequest={handleRequestScreen}
          disabled={requestingPermission !== null}
          actionLabel={
            requestingPermission === "screen" ? t("Checking…") : t("Continue")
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
          label={t("Notifications")}
          description={t("Get reminders before meetings start")}
          status={permissions?.notifications ?? "not-determined"}
          required={false}
          onRequest={handleRequestNotifications}
          disabled={requestingPermission !== null}
          actionLabel={
            requestingPermission === "notifications"
              ? t("Checking…")
              : t("Enable")
          }
        />

        {isMac &&
          notificationsAttempted &&
          permissions?.notifications !== "granted" && (
            <NotificationsPermissionHint isDevBuild={import.meta.env.DEV} />
          )}
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={onComplete}
          disabled={!requiredGranted || requestingPermission !== null}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-[14px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t("Continue")}
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            className="h-4 w-4 rtl:-scale-x-100"
          />
        </button>
        {!requiredGranted && (
          <span className="text-[12.5px] text-muted-foreground">
            {t("Allow the microphone and system audio to continue")}
          </span>
        )}
      </div>
    </div>
  );
}
