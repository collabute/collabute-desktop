import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ArrowDown01Icon, ArrowUp01Icon, CheckmarkCircle01Icon, NineCircleIcon, RotateClockwiseIcon, SquareArrowUp01Icon } from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@renderer/components/ui/button";
import { Badge } from "@renderer/components/ui/badge";
import { Card, CardContent } from "@renderer/components/ui/card";
import { cn } from "@renderer/lib/utils";
import { useUpdateStatus } from "@renderer/features/settings/hooks/use-update-status";

const releaseNotesUrl = "https://collabute.com/releases";
const openMojiUrl = "https://openmoji.org/";

type UpdateBadgeConfig = {
  label: string;
  className: string;
  icon?: React.ReactNode;
};

export function AboutSettings() {
  const [version, setVersion] = useState<string>("—");
  const [isChecking, setIsChecking] = useState(false);
  const { status, check, download, install } = useUpdateStatus();

  useEffect(() => {
    let isMounted = true;

    window.collabute.app
      .getVersion()
      .then((appVersion) => {
        if (isMounted) {
          setVersion(appVersion);
        }
      })
      .catch(() => {
        if (isMounted) {
          setVersion("Unknown");
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const badgeConfig = useMemo<UpdateBadgeConfig>(() => {
    switch (status.status) {
      case "checking":
        return {
          label: "Checking",
          className: "bg-muted text-muted-foreground border-0",
        };
      case "available":
        return {
          label: "Update available",
          className: "bg-primary/15 text-primary border-0",
          icon: <HugeiconsIcon icon={ArrowUp01Icon} className="h-3 w-3" />,
        };
      case "downloading":
        return {
          label: "Downloading",
          className: "bg-primary/15 text-primary border-0",
        };
      case "downloaded":
        return {
          label: "Ready to install",
          className: "bg-success/15 text-success border-0",
          icon: <HugeiconsIcon icon={CheckmarkCircle01Icon} className="h-3 w-3" />,
        };
      case "error":
        return {
          label: "Update error",
          className: "bg-destructive/15 text-destructive border-0",
          icon: <HugeiconsIcon icon={NineCircleIcon} className="h-3 w-3" />,
        };
      case "not-available":
        return {
          label: "Up to date",
          className: "bg-muted text-muted-foreground border-0",
        };
      default:
        return {
          label: "Idle",
          className: "bg-muted text-muted-foreground border-0",
        };
    }
  }, [status.status]);

  const progress = Math.min(100, Math.max(0, status.progress ?? 0));

  const handleCheck = useCallback(async () => {
    setIsChecking(true);
    try {
      await check();
    } finally {
      setIsChecking(false);
    }
  }, [check]);

  const handleOpenReleaseNotes = useCallback(() => {
    void window.collabute.shell.openExternal(releaseNotesUrl);
  }, []);

  const handleOpenOpenMoji = useCallback(() => {
    void window.collabute.shell.openExternal(openMojiUrl);
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h3 className="text-label">App</h3>
        <Card className="border-border py-0">
          <CardContent className="p-4 flex items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium text-foreground">
                Collabute Desktop
              </span>
              <span className="text-xs text-muted-foreground">
                Version {version}
              </span>
            </div>
            <Badge
              variant="secondary"
              className={cn("gap-1", badgeConfig.className)}
            >
              {badgeConfig.icon}
              {badgeConfig.label}
            </Badge>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-label">Updates</h3>
        <Card className="border-border py-0">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium text-foreground">
                  {status.status === "available"
                    ? `Version ${status.version ?? "new"} is available`
                    : status.status === "downloaded"
                      ? "Update ready to install"
                      : status.status === "downloading"
                        ? "Downloading update"
                        : "Stay up to date"}
                </span>
                <span className="text-xs text-muted-foreground">
                  {status.status === "available"
                    ? "Download the update to keep your app secure and fast."
                    : status.status === "downloaded"
                      ? "Restart to finish installing the update."
                      : status.status === "downloading"
                        ? "Download in progress. You can keep working."
                        : "Check for updates when you want the latest features."}
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleCheck}
                disabled={isChecking || status.status === "checking"}
                className="gap-1.5"
              >
                <HugeiconsIcon icon={RotateClockwiseIcon} className={cn(
                                                  "h-3.5 w-3.5",
                                                  (isChecking || status.status === "checking") &&
                                                    "animate-spin"
                                                )} />
                Check
              </Button>
            </div>

            {status.status === "available" && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">
                  Current version {version}
                </span>
                <Button size="sm" onClick={download} className="gap-1.5">
                  <HugeiconsIcon icon={ArrowDown01Icon} className="h-3.5 w-3.5" />
                  Download update
                </Button>
              </div>
            )}

            {status.status === "downloading" && (
              <div className="space-y-2">
                <div className="h-1.5 bg-border rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{progress.toFixed(0)}% complete</span>
                  <span>
                    {status.version ? `v${status.version}` : "Preparing"}
                  </span>
                </div>
              </div>
            )}

            {status.status === "downloaded" && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">
                  Update downloaded{" "}
                  {status.version ? `(${status.version})` : ""}
                </span>
                <Button size="sm" onClick={install} className="gap-1.5">
                  <HugeiconsIcon icon={ArrowUp01Icon} className="h-3.5 w-3.5" />
                  Restart to update
                </Button>
              </div>
            )}

            {status.status === "error" && (
              <div className="flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-xs text-destructive">
                <HugeiconsIcon icon={NineCircleIcon} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Update check failed.{" "}
                  {status.error ? `Details: ${status.error}` : ""}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={handleOpenReleaseNotes}
              className="flex items-center gap-1 text-xs text-primary hover:underline"
            >
              Release notes
              <HugeiconsIcon icon={SquareArrowUp01Icon} className="h-3 w-3" />
            </button>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-label">Credits</h3>
        <Card className="border-border py-0">
          <CardContent className="p-4">
            <p className="text-xs leading-5 text-muted-foreground">
              Emoji artwork designed by{" "}
              <button
                type="button"
                onClick={handleOpenOpenMoji}
                className="font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                OpenMoji
              </button>{" "}
              — the open-source emoji and icon project, licensed under CC
              BY-SA 4.0. Artwork is rendered as tinted monochrome masks to match
              Collabute's interface.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
