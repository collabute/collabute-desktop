import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Loading03Icon,
  Wifi01Icon,
} from "@hugeicons/core-free-icons";

interface OfflineOverlayProps {
  isVisible: boolean;
}

export function OfflineOverlay({ isVisible }: OfflineOverlayProps) {
  if (!isVisible) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-background/80 backdrop-blur-sm"
      role="alertdialog"
      aria-live="assertive"
      aria-modal="true"
    >
      <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-xl border border-border bg-card px-6 py-5 text-center shadow-lg">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
          <HugeiconsIcon
            icon={Wifi01Icon}
            className="h-5 w-5 text-muted-foreground"
          />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-foreground">
            No internet connection
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <HugeiconsIcon
            icon={Loading03Icon}
            className="h-3.5 w-3.5 animate-spin"
          />
          Trying to reconnect...
        </div>
      </div>
    </div>
  );
}
