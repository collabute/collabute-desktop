import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Loading03Icon,
  Refresh01Icon,
  Wifi01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { t } from "@renderer/lib/i18n";

interface OfflineOverlayProps {
  isVisible: boolean;
  /** A connectivity re-check is currently in flight. */
  isRetrying?: boolean;
  /** Invoked when the user clicks "Try again". */
  onRetry?: () => void;
}

export function OfflineOverlay({
  isVisible,
  isRetrying = false,
  onRetry,
}: OfflineOverlayProps) {
  if (!isVisible) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-background/80 backdrop-blur-sm"
      role="alertdialog"
      aria-live="assertive"
      aria-modal="true"
    >
      <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-xl border border-border bg-card px-6 py-5 text-center shadow-lg">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
          <HugeiconsIcon
            icon={Wifi01Icon}
            className="h-5 w-5 text-muted-foreground"
          />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-foreground">
            {t("No internet connection")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t(
              "Check your network. We’ll reconnect automatically, or you can retry now."
            )}
          </p>
        </div>
        {onRetry ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
            disabled={isRetrying}
            className="gap-2"
          >
            <HugeiconsIcon
              icon={isRetrying ? Loading03Icon : Refresh01Icon}
              className={
                isRetrying ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"
              }
            />
            {isRetrying ? t("Reconnecting…") : t("Try again")}
          </Button>
        ) : (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <HugeiconsIcon
              icon={Loading03Icon}
              className="h-3.5 w-3.5 animate-spin"
            />
            {t("Trying to reconnect…")}
          </div>
        )}
      </div>
    </div>
  );
}
