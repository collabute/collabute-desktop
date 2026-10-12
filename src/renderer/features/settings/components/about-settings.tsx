import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  AlertCircleIcon,
  ArrowDown01Icon,
  ArrowUp01Icon,
  CheckmarkCircle01Icon,
  RefreshIcon,
} from "@hugeicons/core-free-icons";
import { useCallback, useMemo, useState } from "react";
import { Button } from "@renderer/components/ui/button";
import { cn } from "@renderer/lib/utils";
import { SettingsRow, SettingsSection } from "./settings-ui";
import { useUpdateStatus } from "@renderer/features/settings/hooks/use-update-status";
import { useAppVersion } from "@renderer/features/settings/hooks/use-app-version";
import { useIsRecording } from "@renderer/features/recording/hooks/use-is-recording";
import { UpdateProgress, getDownloadPercent } from "./update-progress";
import { t } from "@renderer/lib/i18n";

const openMojiUrl = "https://openmoji.org/";

type UpdateBadgeConfig = {
  label: string;
  className: string;
  icon?: React.ReactNode;
};

/** Adapted from collabute.ai/about ("Why I started it."), in Behrooz's words. */
function FounderNote() {
  return (
    <figure className="px-6 pb-6 pt-6">
      <h3 className="font-display text-[26px] leading-[1.05] tracking-[-0.025em] text-foreground">
        {t("Why I")} <em className="font-light italic">{t("started it.")}</em>
      </h3>
      <blockquote className="mt-4 max-w-[34rem] space-y-3 text-[14px] leading-[1.65] text-muted-foreground">
        <p>
          {t(
            "I started Collabute because I was tired of watching great ideas get lost between meetings. Decisions were made and context was shared, but by the time anyone sat down to act on it, half the detail had slipped away."
          )}
        </p>
        <p>
          {t(
            "I wanted a teammate with a memory, so nobody has to retell the meeting. Thank you for giving it a try."
          )}
        </p>
      </blockquote>
      <figcaption className="font-display mt-5 text-[22px] italic leading-none tracking-[-0.02em] text-foreground">
        {t("— Behrooz")}
      </figcaption>
    </figure>
  );
}

export function AboutSettings() {
  const version = useAppVersion() ?? "—";
  const [isChecking, setIsChecking] = useState(false);
  const { status, check, download, install } = useUpdateStatus();
  const isRecording = useIsRecording();

  const badgeConfig = useMemo<UpdateBadgeConfig>(() => {
    switch (status.status) {
      case "checking":
        return {
          label: t("Checking"),
          className: "bg-muted text-muted-foreground border-0",
        };
      case "available":
        return {
          label: t("Update available"),
          className: "bg-primary/15 text-primary border-0",
          icon: <HugeiconsIcon icon={ArrowUp01Icon} className="h-3 w-3" />,
        };
      case "downloading":
        return {
          label: t("Downloading"),
          className: "bg-primary/15 text-primary border-0",
        };
      case "downloaded":
        return {
          label: t("Ready to install"),
          className: "bg-success/15 text-success border-0",
          icon: (
            <HugeiconsIcon icon={CheckmarkCircle01Icon} className="h-3 w-3" />
          ),
        };
      case "error":
        return {
          label: t("Update error"),
          className: "bg-destructive/15 text-destructive border-0",
          icon: <HugeiconsIcon icon={AlertCircleIcon} className="h-3 w-3" />,
        };
      case "not-available":
        return {
          label: t("Up to date"),
          className: "bg-muted text-muted-foreground border-0",
        };
      default:
        return {
          label: t("Idle"),
          className: "bg-muted text-muted-foreground border-0",
        };
    }
  }, [status.status]);

  const handleCheck = useCallback(async () => {
    setIsChecking(true);
    try {
      await check();
    } finally {
      setIsChecking(false);
    }
  }, [check]);

  const handleOpenOpenMoji = useCallback(() => {
    void window.collabute.shell.openExternal(openMojiUrl);
  }, []);

  const isBusy = isChecking || status.status === "checking";
  const [creditsBefore, creditsAfter] = t(
    "Emoji artwork by {openMoji}, the open-source emoji and icon project, licensed under CC BY-SA 4.0. It’s drawn as tinted single-colour masks to match Collabute."
  ).split("{openMoji}");

  return (
    <div className="space-y-10">
      <SettingsSection label={t("App")}>
        <SettingsRow
          title={t("Collabute for Desktop")}
          description={
            <span className="font-mono text-meta">
              {t("Version {version}", { version })}
            </span>
          }
          control={
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-meta [&_svg]:size-3",
                badgeConfig.className
              )}
            >
              {badgeConfig.icon}
              {badgeConfig.label}
            </span>
          }
        />
      </SettingsSection>

      <SettingsSection label={t("Updates")}>
        <SettingsRow
          title={
            status.status === "available"
              ? status.version
                ? t("Version {version} is available", {
                    version: status.version,
                  })
                : t("A new version is available")
              : status.status === "downloaded"
                ? t("Update ready to install")
                : status.status === "downloading"
                  ? t("Downloading update")
                  : t("Stay up to date")
          }
          description={
            status.status === "available"
              ? t("Download it to keep the app secure and fast.")
              : status.status === "downloaded"
                ? t("Restart to finish installing.")
                : status.status === "downloading"
                  ? t("{percent}% downloaded. You can keep working.", {
                      percent: getDownloadPercent(status),
                    })
                  : t(
                      "Updates install in the background. Check now if you want the latest."
                    )
          }
          control={
            <Button
              variant="outline"
              size="sm"
              onClick={handleCheck}
              disabled={isBusy}
              className="gap-1.5 rounded-full"
            >
              <HugeiconsIcon
                icon={RefreshIcon}
                className={cn(
                  "size-3.5",
                  isBusy && "animate-spin motion-reduce:animate-none"
                )}
              />
              {t("Check")}
            </Button>
          }
        >
          {status.status === "downloading" ? (
            <div className="mt-3">
              <UpdateProgress status={status} />
            </div>
          ) : null}
        </SettingsRow>

        {status.status === "available" ? (
          <SettingsRow
            title={
              <span className="text-muted-foreground">
                {t("You’re on {version}", { version })}
              </span>
            }
            control={
              <Button
                size="sm"
                onClick={download}
                className="gap-1.5 rounded-full"
              >
                <HugeiconsIcon icon={ArrowDown01Icon} className="size-3.5" />
                {t("Download update")}
              </Button>
            }
          />
        ) : null}

        {status.status === "downloaded" ? (
          <SettingsRow
            title={
              <span className="text-muted-foreground">
                {isRecording
                  ? t("Available after your recording ends")
                  : status.version
                    ? t("Downloaded · {version}", { version: status.version })
                    : t("Downloaded")}
              </span>
            }
            control={
              <Button
                size="sm"
                onClick={install}
                disabled={isRecording}
                className="gap-1.5 rounded-full"
              >
                <HugeiconsIcon icon={ArrowUp01Icon} className="size-3.5" />
                {t("Restart to update")}
              </Button>
            }
          />
        ) : null}

        {status.status === "error" ? (
          <SettingsRow
            title={
              <span className="flex items-center gap-2 text-destructive">
                <HugeiconsIcon
                  icon={AlertCircleIcon}
                  className="size-4 shrink-0"
                />
                {status.error.message}
              </span>
            }
            control={
              status.failedAction !== "check" ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full"
                  onClick={
                    status.failedAction === "install" ? install : download
                  }
                  disabled={status.failedAction === "install" && isRecording}
                >
                  {t("Retry")}
                </Button>
              ) : undefined
            }
          />
        ) : null}
      </SettingsSection>

      <SettingsSection label={t("From the founder")}>
        <FounderNote />
      </SettingsSection>

      <SettingsSection label={t("Credits")}>
        <p className="px-5 py-4 text-small leading-relaxed text-muted-foreground">
          {creditsBefore}
          <button
            type="button"
            onClick={handleOpenOpenMoji}
            className="text-lavender underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            OpenMoji
          </button>
          {creditsAfter}
        </p>
      </SettingsSection>
    </div>
  );
}
